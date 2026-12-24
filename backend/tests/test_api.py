from datetime import date
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db import Base, get_db
from app.main import app

@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db] = override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    engine.dispose()

def auth_headers(client, username="alice"):
    response = client.post("/auth/register", json={"username": username, "password": "correct-horse"})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}

def test_authentication(client):
    assert client.get("/categories").status_code == 401
    created = client.post("/auth/register", json={"username": "alice", "password": "correct-horse"})
    assert created.status_code == 201
    assert client.post("/auth/register", json={"username": "alice", "password": "correct-horse"}).status_code == 409
    assert client.post("/auth/login", json={"username": "alice", "password": "wrong-pass"}).status_code == 401
    login = client.post("/auth/login", json={"username": "alice", "password": "correct-horse"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/auth/me", headers=headers).json()["username"] == "alice"

def test_expense_lifecycle_and_reports(client):
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Food"}, headers=headers).json()
    data = {"description": "Lunch", "amount": "12.50", "date": "2026-03-04", "category_id": cat["id"]}
    response = client.post("/expenses", json=data, headers=headers)
    assert response.status_code == 201
    id = response.json()["id"]
    for period in ["daily", "weekly", "monthly", "yearly"]:
        report = client.get("/reports", params={"period": period, "anchor": "2026-03-04"}, headers=headers).json()
        assert report["total"] == "12.50"
    assert client.put(f"/expenses/{id}", json={**data, "amount": "15.00"}, headers=headers).status_code == 200
    assert client.delete(f"/expenses/{id}", headers=headers).status_code == 204
    assert client.get("/expenses", headers=headers).json() == []

def test_budget_validation_and_uniqueness(client):
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Housing"}, headers=headers).json()
    data = {"month": "2026-03-01", "amount": "1200", "category_id": cat["id"]}
    assert client.post("/budgets", json=data, headers=headers).status_code == 201
    assert client.post("/budgets", json=data, headers=headers).status_code == 409
    assert client.post("/budgets", json={**data, "month": "2026-03-02"}, headers=headers).status_code == 422
    assert client.post("/budgets", json={**data, "category_id": 999}, headers=headers).status_code == 404
    assert client.post("/budgets", json={**data, "amount": "-1"}, headers=headers).status_code == 422

def test_month_and_week_boundaries(client):
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Other"}, headers=headers).json()
    for day in ["2026-02-28", "2026-03-01", "2026-03-02", "2026-03-31", "2026-04-01"]:
        client.post("/expenses", json={"description": day, "amount": "1", "date": day, "category_id": cat["id"]}, headers=headers)
    monthly = client.get("/reports?period=monthly&anchor=2026-03-15", headers=headers).json()
    assert monthly["total"] == "3.00"
    weekly = client.get("/reports?period=weekly&anchor=2026-03-01", headers=headers).json()
    assert weekly["start"] == "2026-02-23"
    assert weekly["total"] == "2.00"

def test_expense_excel_export(client):
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Travel"}, headers=headers).json()
    client.post("/expenses", json={"description": "Train", "amount": "25.50", "date": "2026-03-04", "category_id": cat["id"]}, headers=headers)
    response = client.get("/exports/expenses.xlsx?start=2026-03-01&end=2026-03-31", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    assert response.content[:2] == b"PK"

def test_expense_csv_import(client):
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Bills"}, headers=headers).json()
    csv_data = "Date,Description,Amount,Category\n2026-03-05,Internet,49.99,Bills\n"
    response = client.post("/expenses/import", files={"file": ("expenses.csv", csv_data, "text/csv")}, headers=headers)
    assert response.status_code == 200
    assert response.json() == {"imported": 1, "skipped": 0}
    duplicate = client.post("/expenses/import", files={"file": ("expenses.csv", csv_data, "text/csv")}, headers=headers)
    assert duplicate.json() == {"imported": 0, "skipped": 1}
    assert client.get("/expenses", headers=headers).json()[0]["description"] == "Internet"

def test_expense_timestamps_are_stored(client):
    from app.models import Expense
    from sqlalchemy import select
    headers = auth_headers(client)
    cat = client.post("/categories", json={"name": "Timestamped"}, headers=headers).json()
    client.post("/expenses", json={"description": "Audit", "amount": "10", "date": "2026-03-06", "category_id": cat["id"]}, headers=headers)
    db = next(app.dependency_overrides[get_db]())
    expense = db.scalar(select(Expense))
    assert expense.created_at is not None
    assert expense.modified_at is not None
    db.close()
