from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO
import csv
from pathlib import Path
from typing import Annotated, Literal
from fastapi import Depends, FastAPI, File, UploadFile, HTTPException, Response
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl import load_workbook
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from .db import get_db
from .models import Category, Expense, Budget, Income, User
from .auth import create_access_token, get_current_user, hash_password, verify_password

app = FastAPI(title="Ledger API")
DB = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
Money = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]

class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

class CategoryInput(Schema):
    name: str = Field(min_length=1, max_length=80)
    parent_id: int | None = None

class CategoryOut(CategoryInput):
    id: int

class AuthInput(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)

class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str

class UserOut(BaseModel):
    id: int
    username: str
    currency: Literal["AUD", "IDR", "USD"]

class CurrencyInput(BaseModel):
    currency: Literal["AUD", "IDR", "USD"]

class ExpenseInput(Schema):
    description: str = Field(min_length=1, max_length=200)
    amount: Money
    date: date
    category_id: int

class ExpenseOut(ExpenseInput):
    id: int

class IncomeInput(Schema):
    description: str = Field(min_length=1, max_length=200)
    amount: Money
    date: date

class IncomeOut(IncomeInput):
    id: int

class BudgetInput(Schema):
    month: date
    amount: Money
    category_id: int

    @field_validator("month")
    @classmethod
    def first_day(cls, value):
        if value.day != 1:
            raise ValueError("Month must be the first day of the month")
        return value

class BudgetOut(BudgetInput):
    id: int

def category_exists(db, id, user_id):
    if not db.scalar(select(Category).where(Category.id == id, Category.user_id == user_id)):
        raise HTTPException(404, "Category not found")

def save(db, obj):
    db.add(obj)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Record already exists")
    db.refresh(obj)
    return obj

@app.post("/auth/register", response_model=AuthOut, status_code=201)
def register(data: AuthInput, db: DB):
    if db.scalar(select(User).where(User.username == data.username)):
        raise HTTPException(409, "Username is already registered")
    user = User(username=data.username, password_hash=hash_password(data.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return AuthOut(access_token=create_access_token(user), username=user.username)

@app.post("/auth/login", response_model=AuthOut)
def login(data: AuthInput, db: DB):
    user = db.scalar(select(User).where(User.username == data.username))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Invalid username or password", headers={"WWW-Authenticate": "Bearer"})
    return AuthOut(access_token=create_access_token(user), username=user.username)

@app.get("/auth/me", response_model=UserOut)
def me(user: CurrentUser):
    return user

@app.patch("/auth/me", response_model=UserOut)
def update_me(data: CurrencyInput, user: CurrentUser, db: DB):
    user.currency = data.currency
    db.commit()
    db.refresh(user)
    return user

@app.get("/categories", response_model=list[CategoryOut])
def categories(db: DB, user: CurrentUser):
    return db.scalars(select(Category).where(Category.user_id == user.id).order_by(Category.name)).all()

@app.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(data: CategoryInput, db: DB, user: CurrentUser):
    if data.parent_id is not None:
        category_exists(db, data.parent_id, user.id)
    return save(db, Category(**data.model_dump(), user_id=user.id))

@app.get("/expenses", response_model=list[ExpenseOut])
def expenses(db: DB, user: CurrentUser, start: date | None = None, end: date | None = None):
    q = select(Expense).where(Expense.user_id == user.id)
    if start:
        q = q.where(Expense.date >= start)
    if end:
        q = q.where(Expense.date <= end)
    return db.scalars(q.order_by(Expense.date.desc(), Expense.id.desc())).all()

@app.post("/expenses", response_model=ExpenseOut, status_code=201)
def create_expense(data: ExpenseInput, db: DB, user: CurrentUser):
    category_exists(db, data.category_id, user.id)
    return save(db, Expense(**data.model_dump(), user_id=user.id))

@app.put("/expenses/{id}", response_model=ExpenseOut)
def update_expense(id: int, data: ExpenseInput, db: DB, user: CurrentUser):
    obj = db.scalar(select(Expense).where(Expense.id == id, Expense.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Expense not found")
    category_exists(db, data.category_id, user.id)
    for key, value in data.model_dump().items():
        setattr(obj, key, value)
    return save(db, obj)

@app.delete("/expenses/{id}", status_code=204)
def delete_expense(id: int, db: DB, user: CurrentUser):
    obj = db.scalar(select(Expense).where(Expense.id == id, Expense.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Expense not found")
    db.delete(obj)
    db.commit()
    return Response(status_code=204)

@app.get("/income", response_model=list[IncomeOut])
def incomes(db: DB, user: CurrentUser, start: date | None = None, end: date | None = None):
    query = select(Income).where(Income.user_id == user.id)
    if start:
        query = query.where(Income.date >= start)
    if end:
        query = query.where(Income.date <= end)
    return db.scalars(query.order_by(Income.date.desc(), Income.id.desc())).all()

@app.post("/income", response_model=IncomeOut, status_code=201)
def create_income(data: IncomeInput, db: DB, user: CurrentUser):
    return save(db, Income(**data.model_dump(), user_id=user.id))

@app.put("/income/{id}", response_model=IncomeOut)
def update_income(id: int, data: IncomeInput, db: DB, user: CurrentUser):
    obj = db.scalar(select(Income).where(Income.id == id, Income.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Income record not found")
    for key, value in data.model_dump().items():
        setattr(obj, key, value)
    return save(db, obj)

@app.delete("/income/{id}", status_code=204)
def delete_income(id: int, db: DB, user: CurrentUser):
    obj = db.scalar(select(Income).where(Income.id == id, Income.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Income record not found")
    db.delete(obj)
    db.commit()
    return Response(status_code=204)

@app.get("/budgets", response_model=list[BudgetOut])
def budgets(db: DB, user: CurrentUser, month: date | None = None):
    q = select(Budget).where(Budget.user_id == user.id)
    if month:
        q = q.where(Budget.month == month)
    return db.scalars(q.order_by(Budget.month.desc())).all()

@app.post("/budgets", response_model=BudgetOut, status_code=201)
def create_budget(data: BudgetInput, db: DB, user: CurrentUser):
    category_exists(db, data.category_id, user.id)
    return save(db, Budget(**data.model_dump(), user_id=user.id))

@app.put("/budgets/{id}", response_model=BudgetOut)
def update_budget(id: int, data: BudgetInput, db: DB, user: CurrentUser):
    obj = db.scalar(select(Budget).where(Budget.id == id, Budget.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Budget not found")
    category_exists(db, data.category_id, user.id)
    for key, value in data.model_dump().items():
        setattr(obj, key, value)
    return save(db, obj)

@app.delete("/budgets/{id}", status_code=204)
def delete_budget(id: int, db: DB, user: CurrentUser):
    obj = db.scalar(select(Budget).where(Budget.id == id, Budget.user_id == user.id))
    if not obj:
        raise HTTPException(404, "Budget not found")
    db.delete(obj)
    db.commit()
    return Response(status_code=204)

@app.get("/exports/expenses.xlsx")
def export_expenses(db: DB, user: CurrentUser, start: date | None = None, end: date | None = None):
    query = select(Expense, Category).join(Category, Expense.category_id == Category.id).where(
        Expense.user_id == user.id, Category.user_id == user.id
    )
    if start:
        query = query.where(Expense.date >= start)
    if end:
        query = query.where(Expense.date <= end)
    rows = db.execute(query.order_by(Expense.date, Expense.id)).all()
    categories = {c.id: c for c in db.scalars(select(Category).where(Category.user_id == user.id)).all()}
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Expenses"
    headers = ["Date", "Description", "Category", "Subcategory", "Amount", "Currency"]
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="216B53")
    for expense, category in rows:
        parent = categories.get(category.parent_id) if category.parent_id else None
        sheet.append([expense.date, expense.description, parent.name if parent else category.name,
                      category.name if parent else "", float(expense.amount), user.currency])
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for column, width in {"A": 14, "B": 28, "C": 20, "D": 20, "E": 14, "F": 12}.items():
        sheet.column_dimensions[column].width = width
    for cell in sheet["E"][1:]:
        cell.number_format = '#,##0.00'
    buffer = BytesIO()
    workbook.save(buffer)
    buffer.seek(0)
    filename = f"ledger-expenses-{start or 'all'}-{end or 'all'}.xlsx"
    return StreamingResponse(buffer, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": f'attachment; filename="{filename}"'})

def _expense_import_rows(upload: UploadFile):
    content = upload.file.read()
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix == ".csv":
        decoded = content.decode("utf-8-sig")
        return list(csv.DictReader(decoded.splitlines()))
    if suffix in (".xlsx", ".xlsm"):
        workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
        sheet = workbook.active
        rows = list(sheet.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [str(value).strip() if value is not None else "" for value in rows[0]]
        return [dict(zip(headers, row)) for row in rows[1:] if any(value is not None for value in row)]
    raise HTTPException(400, "Upload a .xlsx or .csv file")

@app.post("/expenses/import")
def import_expenses(db: DB, user: CurrentUser, file: UploadFile = File(...)):
    if not file.filename or Path(file.filename).suffix.lower() not in (".xlsx", ".xlsm", ".csv"):
        raise HTTPException(400, "Upload a .xlsx or .csv file")
    try:
        rows = _expense_import_rows(file)
    except UnicodeDecodeError:
        raise HTTPException(400, "CSV files must use UTF-8 encoding")
    if not rows:
        raise HTTPException(400, "The uploaded file has no expense rows")
    categories = {c.name.casefold(): c for c in db.scalars(select(Category).where(Category.user_id == user.id)).all()}
    existing = db.scalars(select(Expense).where(Expense.user_id == user.id)).all()
    duplicate_keys = {(expense.date.isoformat(), expense.description.strip().casefold(), expense.category_id,
                       Decimal(expense.amount).quantize(Decimal("0.01"))) for expense in existing}
    imported = []
    skipped = 0
    errors = []
    required = {"date", "description", "amount", "category"}
    for number, row in enumerate(rows, start=2):
        normalized = {str(key).strip().casefold(): value for key, value in row.items() if key is not None}
        missing = [key for key in required if normalized.get(key) in (None, "")]
        if missing:
            errors.append(f"Row {number}: missing {', '.join(missing)}")
            continue
        try:
            raw_date = normalized["date"]
            expense_date = raw_date.date() if hasattr(raw_date, "date") and not isinstance(raw_date, date) else raw_date
            if isinstance(expense_date, str):
                expense_date = date.fromisoformat(expense_date[:10])
            amount = Decimal(str(normalized["amount"]).replace(",", "")).quantize(Decimal("0.01"))
            if amount <= 0:
                raise ValueError("amount must be greater than zero")
            parent_name = str(normalized["category"]).strip().casefold()
            parent = categories.get(parent_name)
            sub_name = str(normalized.get("subcategory") or "").strip().casefold()
            category = categories.get(sub_name) if sub_name else parent
            if sub_name and (not category or category.parent_id != parent.id):
                raise ValueError(f"subcategory '{normalized['subcategory']}' was not found under '{normalized['category']}'")
            if not category:
                raise ValueError(f"category '{normalized['category']}' was not found")
            description = str(normalized["description"]).strip()
            duplicate_key = (expense_date.isoformat(), description.casefold(), category.id, amount)
            if duplicate_key in duplicate_keys:
                skipped += 1
                continue
            duplicate_keys.add(duplicate_key)
            imported.append(Expense(description=description, amount=amount,
                                    date=expense_date, category_id=category.id, user_id=user.id))
        except (ValueError, TypeError, ArithmeticError) as exc:
            errors.append(f"Row {number}: {exc}")
    if errors:
        raise HTTPException(422, {"message": "Import failed. No rows were saved.", "errors": errors[:20]})
    db.add_all(imported)
    db.commit()
    return {"imported": len(imported), "skipped": skipped}

@app.get("/reports")
def report(db: DB, user: CurrentUser, period: Literal["daily", "weekly", "monthly", "yearly"] = "monthly", anchor: date | None = None):
    anchor = anchor or date.today()
    if period == "daily":
        start, end = anchor, anchor + timedelta(days=1)
    elif period == "weekly":
        start = anchor - timedelta(days=anchor.weekday())
        end = start + timedelta(days=7)
    elif period == "monthly":
        start = anchor.replace(day=1)
        end = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
    else:
        start, end = date(anchor.year, 1, 1), date(anchor.year + 1, 1, 1)
    rows = db.execute(select(Category.id, Category.name, func.sum(Expense.amount))
        .join(Expense, Expense.category_id == Category.id)
        .where(Expense.date >= start, Expense.date < end, Expense.user_id == user.id)
        .group_by(Category.id, Category.name).order_by(func.sum(Expense.amount).desc())).all()
    total = sum((r[2] for r in rows), Decimal(0))
    daily = db.execute(select(Expense.date, func.sum(Expense.amount))
        .where(Expense.date >= start, Expense.date < end, Expense.user_id == user.id)
        .group_by(Expense.date).order_by(Expense.date)).all()
    return {"start": start, "end_exclusive": end, "total": str(total),
        "categories": [{"id": r[0], "name": r[1], "amount": str(r[2])} for r in rows],
        "daily": [{"date": r[0], "amount": str(r[1])} for r in daily]}
