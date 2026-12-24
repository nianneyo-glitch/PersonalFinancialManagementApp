# Ledger

A responsive personal finance workspace built with React, TypeScript, FastAPI, SQLAlchemy and PostgreSQL.

## Run with Docker

Install Docker with Compose, then run from the project root.

```sh
docker compose up --build
```

Open http://localhost:5173 for the dashboard and http://localhost:8000/docs for the API explorer. The backend applies migrations and inserts sample expenses and budgets on first startup. Data persists in the `ledger_data` volume. Use `docker compose down` to stop the services. Removing the volume deletes the stored data.

## Run locally

Install Python 3.12, Node.js 22 and PostgreSQL. Create a database and set `DATABASE_URL` to its SQLAlchemy PostgreSQL URL, for example `postgresql+psycopg://finance:finance@localhost:5432/finance`.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL=postgresql+psycopg://finance:finance@localhost:5432/finance
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

In another terminal:

```sh
cd frontend
npm install
npm run dev
```

The frontend proxies `/api` to the backend at port 8000. Set `API_PROXY_TARGET` to use another backend address.

## Features

- Overview with monthly budget progress and spending breakdown
- Create, edit and delete dated expenses
- Create categories and set monthly category budgets
- Daily, weekly, monthly and yearly reports with category totals
- Per-user currency selection for AUD, IDR and USD
- Hierarchical categories with optional subcategories
- Excel export for filtered expense history
- Excel and CSV import for expense history
- Income tracking with monthly totals
- Responsive navigation and layouts for desktop and mobile browsers

Authentication uses username/password registration and signed JWT access tokens. Passwords are stored as salted scrypt hashes. Set a long random `JWT_SECRET` in production. The seeded demo account is `demo` with password `demo-password`. Change or remove that account before any real deployment. Each user can select AUD, IDR or USD from the dashboard.

## API

The REST API exposes `/auth/register`, `/auth/login`, `/auth/me`, `/categories`, `/expenses`, `/expenses/import`, `/income`, `/budgets`, `/exports/expenses.xlsx` and `/reports`. Send the returned token as `Authorization: Bearer <token>`. Ledger routes require authentication and are scoped to the current user. Categories accept an optional `parent_id` to create a subcategory. Expenses accept inclusive `start` and `end` filters. Income records use `description`, `amount` and `date` fields and support the same CRUD operations and date filters. The dashboard shows the current month’s income alongside budget progress. The Excel export accepts the same filters and includes date, description, category, subcategory, amount and currency columns. The import endpoint accepts `.xlsx` or `.csv` files with `Date`, `Description`, `Amount`, `Category` and optional `Subcategory` columns. Categories must already exist for the current user. Exact duplicate imports are skipped and returned in the `skipped` count. The UI asks for confirmation before saving an exact duplicate expense. Budgets accept a first-of-month `month` filter. Reports accept `period=daily|weekly|monthly|yearly` and an ISO `anchor` date. Weeks start on Monday. Monetary amounts are returned as decimal strings.

## Tests and builds

```sh
cd backend
pytest
```

```sh
cd frontend
npm test
npm run build
```

Backend tests use an isolated in-memory SQLite database. Production uses PostgreSQL. Alembic migrations live in `backend/alembic/versions`. Sample data is inserted only when the categories table is empty.
