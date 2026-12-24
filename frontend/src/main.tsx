import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  api,
  send,
  money,
  localDate,
  monthStart,
  currencies,
  downloadExpenses,
  uploadExpenses,
  type Currency,
  type Category,
  type Expense,
  type Income,
  type Budget,
  type Report,
  type Period,
} from "./lib";
import { Icon, categoryIcon } from "./icons";
import "./style.css";

const colors = [
  "#216b53",
  "#a4c9a4",
  "#e7b96b",
  "#91a8bd",
  "#b9a6cb",
  "#d7b3a1",
];
type Page = "Overview" | "Expenses" | "Income" | "Budgets" | "Reports";
type Modal = "expense" | "income" | "budget" | "category" | null;
type PendingExpense = { description: string; amount: string; date: string; category_id: number };
type ExpenseSort = "date-desc" | "date-asc" | "amount-desc" | "amount-asc" | "description";
const nav: [Page, string][] = [
  ["Overview", "grid"],
  ["Expenses", "list"],
  ["Income", "trend"],
  ["Budgets", "wallet"],
  ["Reports", "chart"],
];
const pretty = (d: string, options: Intl.DateTimeFormatOptions) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-US", options);
function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: (token: string) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login"),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await api<{ access_token: string }>(
        `/auth/${mode}`,
        send("POST", { username, password }),
      );
      localStorage.setItem("ledger_token", result.access_token);
      onAuthenticated(result.access_token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-brand">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div>
            <b>MyFit</b>
            <small>MY FINANCIAL TRACKER</small>
          </div>
        </div>
        <div>
          <div className="eyebrow accent">SECURE WORKSPACE</div>
          <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p>
            {mode === "login"
              ? "Sign in to access your financial tracker."
              : "Start tracking your money in a private ledger."}
          </p>
        </div>
        <label>
          Username
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={50}
            pattern="[A-Za-z0-9_.-]+"
            autoComplete="username"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            maxLength={128}
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
          />
        </label>
        {mode === "register" && (
          <small className="muted">Use at least 8 characters.</small>
        )}
        {error && <div className="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : "Create account"}
        </button>
        <button
          type="button"
          className="text-button auth-switch"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login"
            ? "Don't have an account? Create one"
            : "Already have an account? Sign in"}
        </button>
      </form>
    </div>
  );
}
function App() {
  const [token, setToken] = useState(() =>
    localStorage.getItem("ledger_token"),
  );
  const [currency, setCurrency] = useState<Currency>(
    () => (localStorage.getItem("ledger_currency") as Currency) || "USD",
  );
  const [page, setPage] = useState<Page>("Overview"),
    [month, setMonth] = useState(monthStart(localDate()));
  const [categories, setCategories] = useState<Category[]>([]),
    [expenses, setExpenses] = useState<Expense[]>([]),
    [incomes, setIncomes] = useState<Income[]>([]),
    [budgets, setBudgets] = useState<Budget[]>([]),
    [report, setReport] = useState<Report | null>(null);
  const [period, setPeriod] = useState<Period>("monthly"),
    [anchor, setAnchor] = useState(localDate());
  const [modal, setModal] = useState<Modal>(null),
    [editing, setEditing] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [selectedParentId, setSelectedParentId] = useState("");
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState("");
  const [error, setError] = useState(""),
    [formError, setFormError] = useState(""),
    [loading, setLoading] = useState(true),
    [revision, setRevision] = useState(0),
    [menu, setMenu] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingExpense, setPendingExpense] = useState<PendingExpense | null>(null);
  const [expensePage, setExpensePage] = useState(1);
  const [expenseSort, setExpenseSort] = useState<ExpenseSort>("date-desc");
  const [expenseActionsOpen, setExpenseActionsOpen] = useState(false);
  const [username, setUsername] = useState("");
  useEffect(() => {
    if (!token) return;
    api<{ currency: Currency, username:string }>("/auth/me")
      .then((user) => {
        localStorage.setItem("ledger_currency", user.currency);
        setCurrency(user.currency);
        setUsername(user.username);
      })
      .catch(() => {});
  }, [token]);
  async function changeCurrency(value: Currency) {
    setCurrency(value);
    localStorage.setItem("ledger_currency", value);
    try {
      await api("/auth/me", send("PATCH", { currency: value }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function exportCurrentExpenses() {
    setExpenseActionsOpen(false);
    setExporting(true);
    try {
      await downloadExpenses(month, endMonth);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  async function importExpenseFile(event: React.ChangeEvent<HTMLInputElement>) {
    setExpenseActionsOpen(false);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setExporting(true);
    try {
      const result = await uploadExpenses(file);
      setError(`Imported ${result.imported} expense${result.imported === 1 ? "" : "s"}; skipped ${result.skipped} duplicate${result.skipped === 1 ? "" : "s"}.`);
      setRevision((r) => r + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  const nextMonth = (() => {
    const d = new Date(month + "T12:00:00");
    d.setMonth(d.getMonth() + 1);
    return localDate(d);
  })();
  const endMonth = (() => {
    const d = new Date(nextMonth + "T12:00:00");
    d.setDate(d.getDate() - 1);
    return localDate(d);
  })();
  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api<Category[]>("/categories"),
      api<Expense[]>("/expenses?start=" + month + "&end=" + endMonth),
      api<Income[]>("/income?start=" + month + "&end=" + endMonth),
      api<Budget[]>("/budgets?month=" + month),
      api<Report>(
        "/reports?period=" +
          (page === "Reports" ? period : "monthly") +
          "&anchor=" +
          (page === "Reports" ? anchor : month),
      ),
    ])
      .then(([c, e, i, b, r]) => {
        if (active) {
          setCategories(c);
          setExpenses(e);
          setIncomes(i);
          setBudgets(b);
          setReport(r);
        }
      })
      .catch((e) => {
        if (active) setError(e.message || "Unable to connect to the API.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, month, endMonth, page, period, anchor, revision]);
  useEffect(() => {
    setExpensePage(1);
  }, [month, page, expenseSort]);
  const expensePageSize = 10;
  const expensePageCount = Math.max(1, Math.ceil(expenses.length / expensePageSize));
  useEffect(() => {
    setExpensePage((current) => Math.min(current, Math.max(1, Math.ceil(expenses.length / expensePageSize))));
  }, [expenses.length]);
  if (!token) return <AuthScreen onAuthenticated={setToken} />;
  const total = expenses.reduce((a, e) => a + Number(e.amount), 0),
    incomeTotal = incomes.reduce((a, income) => a + Number(income.amount), 0),
    budget = budgets.reduce((a, b) => a + Number(b.amount), 0);
  const remaining = budget - total,
    used = budget ? Math.round((total / budget) * 100) : 0;
  const cat = (id: number) => categories.find((c) => c.id === id);
  const color = (id: number) => colors[Math.max(id - 1, 0) % colors.length];
  const sortedExpenses = [...expenses].sort((a, b) => {
    if (expenseSort === "description") return a.description.localeCompare(b.description);
    if (expenseSort === "amount-desc" || expenseSort === "amount-asc") {
      const difference = Number(a.amount) - Number(b.amount);
      return expenseSort === "amount-desc" ? -difference : difference;
    }
    const difference = a.date.localeCompare(b.date);
    return expenseSort === "date-desc" ? -difference : difference;
  });
  const pagedExpenses = sortedExpenses.slice((expensePage - 1) * expensePageSize, expensePage * expensePageSize);
  const open = (m: Modal, e: Expense | null = null) => {
    setEditing(e);
    setFormError("");
    const selectedId = e?.category_id || (m === "budget" ? budgets.find((b) => b.category_id)?.category_id : undefined);
    const selectedCategory = selectedId ? categories.find((c) => c.id === selectedId) : undefined;
    setSelectedParentId(String(selectedCategory?.parent_id || selectedCategory?.id || categories.find((c) => !c.parent_id)?.id || ""));
    setSelectedSubcategoryId(selectedCategory?.parent_id ? String(selectedCategory.id) : "");
    setModal(m);
    setMenu(false);
    setExpenseActionsOpen(false);
  };
  const openIncome = (income: Income | null = null) => {
    setEditingIncome(income);
    setEditing(null);
    setFormError("");
    setModal("income");
    setMenu(false);
  };
  const navigate = (p: Page) => {
    setPage(p);
    setMenu(false);
  };
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setFormError("");
    const f = new FormData(ev.currentTarget);
    try {
      if (modal === "income") {
        const data = {
          description: String(f.get("description") || ""),
          amount: String(f.get("amount") || ""),
          date: String(f.get("date") || ""),
        };
        await api("/income" + (editingIncome ? "/" + editingIncome.id : ""), send(editingIncome ? "PUT" : "POST", data));
        setMonth(monthStart(data.date));
      } else if (modal === "expense") {
        const selectedCategoryId = Number(f.get("subcategory") || f.get("parentCategory"));
        const data: PendingExpense = {
          description: String(f.get("description") || ""),
          amount: String(f.get("amount") || ""),
          date: String(f.get("date") || ""),
          category_id: selectedCategoryId,
        };
        const duplicate = expenses.some((expense) =>
          expense.id !== editing?.id &&
          expense.date === String(f.get("date")) &&
          expense.description.trim().toLocaleLowerCase() === String(f.get("description")).trim().toLocaleLowerCase() &&
          expense.category_id === selectedCategoryId &&
          Number(expense.amount).toFixed(2) === Number(f.get("amount")).toFixed(2),
        );
        if (duplicate) {
          setPendingExpense(data);
          return;
        }
        await api(
          "/expenses" + (editing ? "/" + editing.id : ""),
          send(editing ? "PUT" : "POST", data),
        );
        setMonth(monthStart(String(data.date)));
      } else if (modal === "category") {
        const parent = f.get("parent");
        await api("/categories", send("POST", {
          name: f.get("name"),
          parent_id: parent ? Number(parent) : null,
        }));
      } else if (modal === "budget") {
        const id = Number(f.get("subcategory") || f.get("parentCategory")),
          existing = budgets.find((b) => b.category_id === id);
        await api(
          "/budgets" + (existing ? "/" + existing.id : ""),
          send(existing ? "PUT" : "POST", {
            month,
            category_id: id,
            amount: f.get("amount"),
          }),
        );
      }
      setModal(null);
      setRevision((r) => r + 1);
    } catch (e) {
      setFormError((e as Error).message);
    }
  }
  async function savePendingExpense() {
    if (!pendingExpense) return;
    try {
      await api(
        "/expenses" + (editing ? "/" + editing.id : ""),
        send(editing ? "PUT" : "POST", pendingExpense),
      );
      setMonth(monthStart(pendingExpense.date));
      setPendingExpense(null);
      setModal(null);
      setRevision((r) => r + 1);
    } catch (e) {
      setFormError((e as Error).message);
      setPendingExpense(null);
    }
  }
  async function remove(e: Expense) {
    if (!window.confirm("Delete this expense?")) return;
    try {
      await api("/expenses/" + e.id, { method: "DELETE" });
      setRevision((r) => r + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  const monthPicker = (
    <label className="date-picker">
      <Icon name="calendar" size={17} />
      <span>{pretty(month, { month: "short", year: "numeric" })}</span>
      <Icon name="down" size={15} />
      <input
        aria-label="Select month"
        type="month"
        value={month.slice(0, 7)}
        onChange={(e) => e.target.value && setMonth(e.target.value + "-01")}
      />
    </label>
  );
  const expenseTable = (all = false) => (
    <section className="panel transactions">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">ACTIVITY</div>
          <h2>{all ? "Expense history" : "Recent expenses"}</h2>
        </div>
        {!all && (
          <button className="text-button" onClick={() => navigate("Expenses")}>
            View all <Icon name="arrow" size={16} />
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Expense</th>
              <th>Category</th>
              <th>Date</th>
              <th className="right">Amount</th>
              {all && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {(all ? pagedExpenses : expenses.slice(0, 5)).map((e) => (
              <tr key={e.id}>
                <td>
                  <div className="expense-name">
                    <span
                      className="mini-icon"
                      style={{
                        background: color(e.category_id) + "20",
                        color: color(e.category_id),
                      }}
                    >
                      <Icon
                        name={categoryIcon(cat(e.category_id)?.name || "")}
                        size={18}
                      />
                    </span>
                    <strong>{e.description}</strong>
                  </div>
                </td>
                <td>
                  <span className="tag">
                    {cat(e.category_id)?.name || "Unknown"}
                  </span>
                </td>
                <td className="muted">
                  {pretty(e.date, { month: "short", day: "numeric" })}
                </td>
                <td className="right amount">−{money(e.amount)}</td>
                {all && (
                  <td>
                    <button
                      className="small"
                      onClick={() => open("expense", e)}
                    >
                      Edit
                    </button>{" "}
                    <button className="small danger" onClick={() => remove(e)}>
                      Delete
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {!expenses.length && (
              <tr>
                <td colSpan={all ? 5 : 4} className="empty">
                  No expenses for this month.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {all && expenses.length > 0 && (
        <div className="pagination" aria-label="Expense pagination">
          <span>Showing <strong>{(expensePage - 1) * expensePageSize + 1}–{Math.min(expensePage * expensePageSize, expenses.length)}</strong> of <strong>{expenses.length}</strong> records</span>
          {expenses.length > expensePageSize && <>
            <button className="small" disabled={expensePage === 1} onClick={() => setExpensePage((current) => Math.max(1, current - 1))}>Previous</button>
            <span>Page {expensePage} of {expensePageCount}</span>
            <button className="small" disabled={expensePage === expensePageCount} onClick={() => setExpensePage((current) => Math.min(expensePageCount, current + 1))}>Next</button>
          </>}
        </div>
      )}
    </section>
  );
  const incomeTable = () => (
    <section className="panel transactions">
      <div className="panel-heading"><div><div className="eyebrow">CASH IN</div><h2>Income history</h2></div></div>
      <div className="table-wrap"><table><thead><tr><th>Income</th><th>Date</th><th className="right">Amount</th><th>Actions</th></tr></thead><tbody>
        {incomes.map((income) => <tr key={income.id}><td><strong>{income.description}</strong></td><td className="muted">{pretty(income.date, {month:"short", day:"numeric"})}</td><td className="right amount positive">+{money(income.amount)}</td><td><button className="small" onClick={() => openIncome(income)}>Edit</button> <button className="small danger" onClick={async () => { if (!window.confirm("Delete this income record?")) return; await api("/income/" + income.id, {method:"DELETE"}); setRevision((r) => r + 1); }}>Delete</button></td></tr>)}
        {!incomes.length && <tr><td colSpan={4} className="empty">No income recorded for this month.</td></tr>}
      </tbody></table></div>
    </section>
  );
  const breakdown = (() => {
    const items = categories
      .map((c) => ({
        ...c,
        amount: expenses
          .filter((e) => e.category_id === c.id)
          .reduce((s, e) => s + Number(e.amount), 0),
      }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    let pos = 0;
    const segments = items.map((c) => {
      const start = pos;
      pos += (c.amount / (total || 1)) * 100;
      return color(c.id) + " " + start + "% " + pos + "%";
    });
    return (
      <section className="panel breakdown">
        <div className="eyebrow">SPENDING MIX</div>
        <h2>By category</h2>
        <div
          className="donut"
          style={{
            background: segments.length
              ? "conic-gradient(" + segments.join(",") + ")"
              : "#e6e9df",
          }}
        >
          <div className="donut-hole">
            <span>Total spent</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
        <div className="legend">
          {items.map((c) => (
            <div className="legend-row" key={c.id}>
              <i style={{ background: color(c.id) }} />
              <span>{c.name}</span>
              <strong>{Math.round((c.amount / (total || 1)) * 100)}%</strong>
            </div>
          ))}
        </div>
        {!items.length && <p className="muted">No spending yet.</p>}
      </section>
    );
  })();
  return (
    <div className="shell">
      <header className="mobile-head">
        <button
          className="icon-button"
          onClick={() => setMenu(!menu)}
          aria-label="Toggle navigation"
        >
          <Icon name={menu ? "close" : "menu"} />
        </button>
        <span className="mobile-brand">MyFit</span>
      </header>
      <aside className={menu ? "sidebar visible" : "sidebar"}>
        <div className="brand">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div>
            <b>MyFit</b>
            <small>Financial Tracker</small>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map(([p, i]) => (
            <button
              key={p}
              className={page === p ? "nav-item active" : "nav-item"}
              onClick={() => navigate(p)}
            >
              <Icon name={i} size={20} />
              {p}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">{username.charAt(0).toUpperCase()}</div>
          <button
            className="small logout"
            onClick={() => {
              localStorage.removeItem("ledger_token");
              localStorage.removeItem("ledger_currency");
              setToken(null);
            }}
          >
            Log out
          </button>
        </div>
      </aside>
      <main>
        <div className="content">
          <div className="topline">
            <span>
              Workspace <span className="slash">/</span> <b>{page}</b>
            </span>
            <span className="live-date">
              <Icon name="calendar" size={15} />
              {pretty(localDate(), {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
              <select
                className="currency-select"
                aria-label="Currency"
                value={currency}
                onChange={(e) => changeCurrency(e.target.value as Currency)}
              >
                {currencies.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </span>
          </div>
          <div className="page-heading">
            <div>
              <div className="eyebrow accent">FINANCIAL TRACKER</div>
              <h1>{page === "Overview" ? (username ? `Hello, ${username}` : "Financial overview") : page}</h1>
              <p>
                {page === "Overview"
                  ? "Your money, clearly in view."
                  : page === "Expenses"
                    ? "Track and manage your daily spending."
                    : page === "Income"
                      ? "Track money coming into your accounts."
                    : page === "Budgets"
                      ? "Plan your monthly spending by category."
                      : "Explore your spending over time."}
              </p>
            </div>
            <div className="heading-actions">
              {page !== "Reports" && monthPicker}
              {page === "Expenses" && (
                <select className="sort-select" aria-label="Sort expenses" value={expenseSort} onChange={(e) => setExpenseSort(e.target.value as ExpenseSort)}>
                  <option value="date-desc">Newest first</option>
                  <option value="date-asc">Oldest first</option>
                  <option value="amount-desc">Amount high to low</option>
                  <option value="amount-asc">Amount low to high</option>
                  <option value="description">Description A–Z</option>
                </select>
              )}
              {page === "Expenses" ? (
                <div className="actions-menu">
                  <button className="primary" onClick={() => setExpenseActionsOpen((open) => !open)} aria-expanded={expenseActionsOpen}>
                    <Icon name="plus" size={18} /> Actions <Icon name="down" size={15} />
                  </button>
                  {expenseActionsOpen && (
                    <div className="actions-dropdown">
                      <button onClick={() => open("expense")}><Icon name="plus" size={17} /> Add expense</button>
                      <label>
                        <Icon name="arrow" size={17} /> {exporting ? "Importing…" : "Import Excel/CSV"}
                        <input type="file" accept=".xlsx,.xlsm,.csv" onChange={importExpenseFile} disabled={exporting} />
                      </label>
                      <button onClick={exportCurrentExpenses} disabled={exporting}><Icon name="arrow" size={17} /> Export Excel</button>
                    </div>
                  )}
                </div>
              ) : (
                <button className="primary" onClick={() => page === "Budgets" ? open("budget") : page === "Income" ? openIncome() : open("expense")}>
                  <Icon name="plus" size={18} /> {page === "Budgets" ? "Set budget" : page === "Income" ? "Add income" : "Add expense"}
                </button>
              )}
            </div>
          </div>
          {error && (
            <div className="alert">
              {error}{" "}
              <button onClick={() => setRevision((r) => r + 1)}>Retry</button>
            </div>
          )}
          {loading && <div className="loading">Updating ledger…</div>}
          {page === "Overview" && (
            <>
              <div className="metrics">
                <article className="metric hero">
                  <div className="metric-top">
                    <span>Monthly budget</span>
                    <Icon name="wallet" />
                  </div>
                  <strong>{money(budget)}</strong>
                  <small>Across {budgets.length} categories</small>
                  <div className="hero-art" />
                </article>
                <article className="metric">
                  <div className="metric-top">
                    <span>Amount spent</span>
                    <Icon name="trend" />
                  </div>
                  <strong>{money(total)}</strong>
                  <small>{expenses.length} recorded expenses</small>
                </article>
                <article className="metric">
                  <div className="metric-top">
                    <span>Income this month</span>
                    <Icon name="arrow" />
                  </div>
                  <strong className="positive">{money(incomeTotal)}</strong>
                  <small>{incomes.length} income records</small>
                </article>
                <article className="metric">
                  <div className="metric-top">
                    <span>Remaining</span>
                    <Icon name="target" />
                  </div>
                  <strong className={remaining < 0 ? "negative" : ""}>
                    {money(remaining)}
                  </strong>
                  <small>Available this month</small>
                </article>
              </div>
              <div className="dashboard-grid">
                <div className="left-stack">
                  <section className="panel progress-panel">
                    <div className="panel-heading">
                      <div>
                        <div className="eyebrow">MONTHLY PLAN</div>
                        <h2>Budget progress</h2>
                      </div>
                      <button
                        className="text-button"
                        onClick={() => navigate("Budgets")}
                      >
                        Manage <Icon name="arrow" size={16} />
                      </button>
                    </div>
                    <div className="progress-caption">
                      <strong>
                        {used}% <span>used</span>
                      </strong>
                      <span>
                        {money(total)} of {money(budget)}
                      </span>
                    </div>
                    <div className="track">
                      <div style={{ width: Math.min(used, 100) + "%" }} />
                    </div>
                    <div className="progress-foot">
                      {money(Math.abs(remaining))}{" "}
                      {remaining >= 0 ? "left in your budget" : "over budget"}
                    </div>
                    <div className="progress-foot">Income this month: {money(incomeTotal)}</div>
                  </section>
                  {expenseTable()}
                </div>
                {breakdown}
              </div>
            </>
          )}
          {page === "Expenses" && expenseTable(true)}
          {page === "Income" && incomeTable()}
          {page === "Budgets" && (
            <>
              <div className="section-actions">
                <button
                  className="text-button"
                  onClick={() => open("category")}
                >
                  <Icon name="plus" size={16} /> Add category
                </button>
              </div>
              <section className="panel">
                <div className="eyebrow">MONTHLY PLAN</div>
                <h2>Category budgets</h2>
                <div className="budget-list">
                  {categories.map((c) => {
                    const b = budgets.find((x) => x.category_id === c.id),
                      spent = expenses
                        .filter((e) => e.category_id === c.id)
                        .reduce((s, e) => s + Number(e.amount), 0);
                    return (
                      <div className="budget-row" key={c.id}>
                        <span
                          className="mini-icon"
                          style={{
                            background: color(c.id) + "20",
                            color: color(c.id),
                          }}
                        >
                          <Icon name={categoryIcon(c.name)} />
                        </span>
                        <div className="budget-detail">
                          <strong>{c.name}</strong>
                          <div className="track">
                            <div
                              style={{
                                width:
                                  Math.min(
                                    b ? (spent / Number(b.amount)) * 100 : 0,
                                    100,
                                  ) + "%",
                                background: color(c.id),
                              }}
                            />
                          </div>
                          <small>
                            {money(spent)} spent of {money(b?.amount || 0)}
                          </small>
                        </div>
                        <button
                          className="small"
                          onClick={() => open("budget")}
                        >
                          Set budget
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
          {page === "Reports" && (
            <section className="panel report-panel">
              <div className="report-controls">
                <div className="tabs">
                  {(["daily", "weekly", "monthly", "yearly"] as Period[]).map(
                    (p) => (
                      <button
                        className={period === p ? "selected" : ""}
                        key={p}
                        onClick={() => setPeriod(p)}
                      >
                        {p}
                      </button>
                    ),
                  )}
                </div>
                <input
                  type="date"
                  aria-label="Report date"
                  value={anchor}
                  onChange={(e) => e.target.value && setAnchor(e.target.value)}
                />
              </div>
              <div className="eyebrow">REPORT TOTAL</div>
              <h2 className="report-total">{money(report?.total || 0)}</h2>
              {report && (
                <p className="muted">
                  {pretty(report.start, { dateStyle: "medium" })} onward ·{" "}
                  {period} report
                </p>
              )}
              <div className="bars">
                {report?.daily.map((d) => (
                  <div className="bar-col" key={d.date}>
                    <div
                      className="bar"
                      title={d.date + " " + money(d.amount)}
                      style={{
                        height:
                          Math.max(
                            4,
                            (Number(d.amount) /
                              Math.max(
                                ...report.daily.map((x) => Number(x.amount)),
                                1,
                              )) *
                              150,
                          ) + "px",
                      }}
                    />
                    <small>
                      {pretty(d.date, { month: "short", day: "numeric" })}
                    </small>
                  </div>
                ))}
              </div>
              <h2>Category totals</h2>
              <div className="legend">
                {report?.categories.map((c) => (
                  <div className="legend-row" key={c.id}>
                    <i style={{ background: color(c.id) }} />
                    <span>{c.name}</span>
                    <strong>{money(c.amount)}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
          <footer>
            MyFit <span>·</span> financial tracker workspace
          </footer>
        </div>
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}
        >
          <form className="dialog" onSubmit={submit}>
            <div className="dialog-head">
              <h2>
                {modal === "expense"
                  ? editing
                    ? "Edit expense"
                    : "Add expense"
                  : modal === "income"
                    ? editingIncome
                      ? "Edit income"
                      : "Add income"
                  : modal === "budget"
                    ? "Set monthly budget"
                    : "Add category"}
              </h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setModal(null)}
                aria-label="Close"
              >
                <Icon name="close" />
              </button>
            </div>
            {modal === "category" ? (
              <>
                <label>
                  Category name
                  <input name="name" required maxLength={80} />
                </label>
                <label>
                  Parent category (optional)
                  <select name="parent" defaultValue="">
                    <option value="">Top-level category</option>
                    {categories.filter((c) => !c.parent_id).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : modal === "income" ? (
              <>
                <label>
                  Description
                  <input name="description" required maxLength={200} defaultValue={editingIncome?.description} />
                </label>
                <label>
                  Amount
                  <input name="amount" type="number" min="0.01" max="9999999999.99" step="0.01" required defaultValue={editingIncome?.amount} />
                </label>
                <label>
                  Date
                  <input name="date" type="date" required defaultValue={editingIncome?.date || (month === monthStart(localDate()) ? localDate() : month)} />
                </label>
              </>
            ) : (
              <>
                {modal === "expense" && (
                  <label>
                    Description
                    <input
                      name="description"
                      required
                      maxLength={200}
                      defaultValue={editing?.description}
                    />
                  </label>
                )}
                <label>
                  Category
                  <select
                    name="parentCategory"
                    required
                    value={selectedParentId}
                    onChange={(event) => {
                      setSelectedParentId(event.target.value);
                      setSelectedSubcategoryId("");
                    }}
                  >
                    {categories.filter((c) => !c.parent_id).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Subcategory (optional)
                  <select
                    name="subcategory"
                    value={selectedSubcategoryId}
                    onChange={(event) => setSelectedSubcategoryId(event.target.value)}
                  >
                    <option value="">Use category directly</option>
                    {categories.filter((c) => String(c.parent_id || "") === selectedParentId).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Amount
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    max="9999999999.99"
                    step="0.01"
                    required
                    defaultValue={editing?.amount}
                  />
                </label>
                {modal === "expense" ? (
                  <label>
                    Date
                    <input
                      name="date"
                      type="date"
                      required
                      defaultValue={
                        editing?.date ||
                        (month === monthStart(localDate())
                          ? localDate()
                          : month)
                      }
                    />
                  </label>
                ) : (
                  <p className="muted">
                    For {pretty(month, { month: "long", year: "numeric" })}.
                    Existing category budgets will be updated.
                  </p>
                )}
              </>
            )}
            {formError && <div className="alert">{formError}</div>}
            <button className="primary" type="submit">
              Save {modal}
            </button>
          </form>
        </div>
      )}
      {pendingExpense && (
        <div className="overlay duplicate-overlay" role="dialog" aria-modal="true" aria-labelledby="duplicate-title">
          <div className="dialog duplicate-dialog">
            <div className="dialog-head">
              <h2 id="duplicate-title">Duplicate expense</h2>
              <button type="button" className="icon-button" onClick={() => setPendingExpense(null)} aria-label="Close">
                <Icon name="close" />
              </button>
            </div>
            <p className="muted">An expense with the same date, description, category, and amount already exists.</p>
            <div className="duplicate-summary">
              <strong>{pendingExpense.description}</strong>
              <span>{pretty(pendingExpense.date, { month: "short", day: "numeric", year: "numeric" })} · {money(pendingExpense.amount)}</span>
            </div>
            <p className="muted">Would you like to save this as another expense?</p>
            <div className="duplicate-actions">
              <button type="button" className="small" onClick={() => setPendingExpense(null)}>Cancel</button>
              <button type="button" className="primary" onClick={savePendingExpense}>Save anyway</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
