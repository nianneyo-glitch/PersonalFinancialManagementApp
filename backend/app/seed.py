from datetime import date, timedelta
from decimal import Decimal
from sqlalchemy import select
from .db import Session
from .models import Category, Expense, Budget, User
from .auth import hash_password

def seed():
    today = date.today()
    month = today.replace(day=1)
    with Session() as db:
        if db.scalar(select(User.id).limit(1)) is not None:
            return
        user = User(username="demo", password_hash=hash_password("demo-password"))
        db.add(user)
        db.flush()
        existing_categories = db.scalars(select(Category)).all()
        if existing_categories:
            for category in existing_categories:
                category.user_id = user.id
            for expense in db.scalars(select(Expense)).all():
                expense.user_id = user.id
            for budget in db.scalars(select(Budget)).all():
                budget.user_id = user.id
            db.commit()
            return
        entries = [("Housing", "1200"), ("Food & dining", "450"), ("Transport", "200"),
                   ("Shopping", "250"), ("Entertainment", "150"), ("Other", "100")]
        cats = []
        for name, amount in entries:
            cat = Category(name=name)
            cat.user_id = user.id
            db.add(cat)
            db.flush()
            cats.append(cat)
            db.add(Budget(month=month, category_id=cat.id, amount=Decimal(amount), user_id=user.id))
        samples = [(0, "Monthly rent", "1050"), (1, "Groceries", "86.40"),
            (2, "Transit pass", "45"), (3, "Home supplies", "38.90"),
            (1, "Coffee and lunch", "24.50"), (4, "Movie tickets", "28"),
            (1, "Weekly groceries", "72.30"), (2, "Rideshare", "19.80"),
            (3, "Bookshop", "32"), (1, "Lunch", "18.75")]
        for i, (idx, description, amount) in enumerate(samples):
            day = max(month, today - timedelta(days=i * 2))
            db.add(Expense(category_id=cats[idx].id, description=description,
                amount=Decimal(amount), date=day, user_id=user.id))
        db.commit()

if __name__ == "__main__":
    seed()
