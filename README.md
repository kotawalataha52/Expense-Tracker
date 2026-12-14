<div align="center">
 <h2>ExpenseIQ</h2>

### *Track every rupee — personal finance, smart CSV imports, budgets, and group debt simplification in one place*

**Log it. Categorize it automatically. Stay on budget. Split and settle with zero friction.**

[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-Frontend-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![JWT](https://img.shields.io/badge/Auth-JWT-000000?style=for-the-badge&logo=jsonwebtokens&logoColor=white)](https://jwt.io)
[![Jest](https://img.shields.io/badge/Tested_with-Jest-C21325?style=for-the-badge&logo=jest&logoColor=white)](https://jestjs.io)
[![GitHub Actions](https://img.shields.io/badge/CI-GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/features/actions)

</div>

---

## 📌 What is Expense Tracker?

**Expense Tracker** is a full-stack **personal finance and group expense management platform**. It brings together the workflows people usually split across spreadsheets, banking apps, and bill-splitting tools into one unified app:

1. **Personal Expense & Budget Management** — log income and expenses, organize spending by custom categories, visualize monthly trends with interactive charts, and set category budgets with real-time progress tracking.
2. **Smart Bank Statement CSV Import** — upload bank statement CSVs, automatically categorize transactions using built-in heuristics and learned merchant rules, and review before committing.
3. **Group Expenses & Debt Simplification** — create shared groups for trips or roommates, log split expenses, and automatically minimize the number of payments needed to settle everyone up.

> **The problem it solves:** manual expense logging falls apart after a week, bank statements are tedious to sort, and group trips end in messy spreadsheets of who owes whom. Expense Tracker closes the loop — *import or log → auto-categorize → track against budgets → split & simplify group debts* — with a clean dashboard that keeps everything in view.

---

## ✨ Feature Highlights

| | Feature | Where it lives |
|---|---|---|
| 📊 | **Interactive financial dashboard** — monthly income/expense summaries, category spending charts, and month-by-month navigation | `frontend/src/pages/dashboard.jsx`, `SpendingChart.jsx`, `MonthPicker.jsx` |
| 💳 | **Full transaction management** — create, edit, filter, and delete personal transactions with modal workflows and confirmation dialogs | `Backend/controllers/transaction.controller.js`, `TransactionModal.jsx` |
| 🎯 | **Monthly category budgets** — set spending limits per category and track real-time utilization against actual expenses | `Backend/controllers/budget.controller.js`, `frontend/src/pages/Budgets.jsx` |
| 🏷️ | **Custom categories** — manage user-defined spending categories across transactions, budgets, and imports | `Backend/controllers/category.controller.js`, `Category.model.js` |
| 📥 | **CSV bank statement importer** — parse uploaded CSV statements (with a sample statement included) and bulk-import transactions | `Backend/controllers/import.controller.js`, `frontend/src/pages/Import.jsx` |
| 🧠 | **Auto-categorizer & merchant rules** — automatically maps merchant descriptions to categories using rule-based matching and persistent `MerchantRule` records | `Backend/utils/categorizer.js`, `MerchantRule.model.js` |
| 👥 | **Group expense splitting** — create groups, manage members, log shared expenses, and view per-group activity | `Backend/controllers/group.controller.js`, `Groups.jsx`, `GroupDetail.jsx` |
| 🧮 | **Debt simplification algorithm** — computes net balances and minimizes the total number of settlement transactions required across a group | `Backend/utils/simplifyDebts.js`, `Backend/tests/simplifyDebts.test.js` |
| 🔐 | **JWT authentication & protected routes** — secure registration/login, auth middleware, Axios interceptors, and React route guards | `auth.controller.js`, `authMiddleware.js`, `AuthContext.jsx`, `ProtectedRoute.jsx` |
| ✅ | **Schema validation & standardized responses** — centralized request validation, `ApiError`, `ApiResponse`, `asyncHandler`, and global error middleware | `Backend/validators/schemas.js`, `Backend/middlewares/validate.js`, `ErrorHandler.js` |
| 🧪 | **Automated Jest test suite & CI** — unit and integration tests for auth, transactions, budgets, CSV import, and debt simplification running on GitHub Actions | `Backend/tests/`, `jest.config.js`, `.github/workflows/ci.yml` |
| 📮 | **Postman collection included** — ready-to-import API collection for local testing and endpoint exploration | `Backend/postman/ExpenseTracker.postman_collection.json` |

---

## 🔄 Smart CSV Import Pipeline

```mermaid
flowchart LR
    A["Upload Bank CSV<br/>(sample_statement.csv)"] --> B["POST /api/import<br/>Parse rows & validate"]
    B --> C["categorizer.js<br/>Match keywords & MerchantRules"]
    C --> D["Preview & Edit<br/>(Import.jsx)"]
    D --> E["Save Transactions<br/>& Learn Merchant Rules"]
    E --> F(["📊 Dashboard & Budgets<br/>Updated Immediately"])
```

The importer pairs `Backend/utils/categorizer.js` with `MerchantRule.model.js` so recurring merchants are recognized automatically on future uploads, cutting down manual cleanup.

---

## 🤝 Group Expense & Debt Simplification Lifecycle

```mermaid
sequenceDiagram
    participant U as Group Member (React)
    participant API as Express API
    participant S as simplifyDebts.js
    participant DB as MongoDB

    U->>API: POST /api/groups (create group + members)
    API->>DB: save Group
    API-->>U: { group }
    U->>API: POST /api/groups/:id/expenses (payer, amount, splits)
    API->>DB: save GroupExpense
    API-->>U: { expense }
    U->>API: GET /api/groups/:id/balances (or detail)
    API->>DB: load Group & GroupExpenses
    API->>S: simplifyDebts(expenses)
    S-->>API: minimal list of settlements (from → to, amount)
    API-->>U: net balances + simplified settlements
```

Instead of every pair of friends paying each other back separately, `simplifyDebts.js` calculates each member's net balance and greedily matches creditors with debtors to minimize total transfers.

---

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph client["🖥️ Frontend — React + Vite + CSS Modules"]
        UI["Dashboard · Budgets · Import<br/>Groups · GroupDetail · Login · Register"]
        CTX["AuthContext · ProtectedRoute · axiosInstance"]
        UI --> CTX
    end
    subgraph server["🟢 Backend — Node.js + Express"]
        MW["authMiddleware · validate (schemas.js) · ErrorHandler"]
        ROUTES["REST Routes<br/>/auth · /transactions · /summary · /categories<br/>/budgets · /groups · /import"]
        CTRL["Controllers & Utils<br/>categorizer.js · simplifyDebts.js · ApiResponse · ApiError"]
        MW --> ROUTES --> CTRL
    end
    DB[("🍃 MongoDB + Mongoose<br/>User · Transaction · Category · Budget<br/>Group · GroupExpense · MerchantRule")]

    CTX -->|"HTTPS + Bearer JWT"| MW
    CTRL --> DB
```

---

## 🛡️ Security & Reliability

- **JWT authentication & route protection:** `Backend/middlewares/authMiddleware.js` verifies bearer tokens on protected endpoints, while `frontend/src/api/axiosInstance.js` and `ProtectedRoute.jsx` handle token attachment and unauthenticated redirects on the client.
- **Centralized request validation:** `Backend/middlewares/validate.js` validates incoming payloads against schemas defined in `Backend/validators/schemas.js` before requests reach controller logic.
- **Consistent error & async handling:** All async controllers are wrapped with `Backend/utils/asyncHandler.js`, throwing structured `ApiError` instances caught by `Backend/middlewares/ErrorHandler.js` so responses remain predictable.
- **Automated testing & CI:** Jest test suites in `Backend/tests/` verify authentication, transaction CRUD, budget calculations, CSV import flows, and edge cases in the debt simplification algorithm on every push via `.github/workflows/ci.yml`.

---

## 📡 API Reference

> **Tip:** Import `Backend/postman/ExpenseTracker.postman_collection.json` into Postman to test all endpoints directly.

| Resource | Base Route | Auth | Purpose |
|---|---|---|---|
| **Auth** | `/api/auth` | 🌐 public / 🔒 JWT | Register, login, and manage authenticated user sessions |
| **Transactions** | `/api/transactions` | 🔒 JWT | Create, list, filter, update, and delete personal transactions |
| **Summary** | `/api/summary` | 🔒 JWT | Monthly totals, category breakdowns, and dashboard analytics |
| **Categories** | `/api/categories` | 🔒 JWT | Create, list, and manage custom expense/income categories |
| **Budgets** | `/api/budgets` | 🔒 JWT | Set monthly category budgets and track spending progress |
| **Groups** | `/api/groups` | 🔒 JWT | Manage shared groups, log group expenses, and compute simplified debts |
| **Import** | `/api/import` | 🔒 JWT | Upload CSV bank statements, auto-categorize rows, and manage merchant rules |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js 18+**
- **MongoDB** — local instance or [MongoDB Atlas](https://www.mongodb.com/atlas)

### 1 · Clone

```bash
git clone https://github.com/kotawalataha52/expense-tracker.git
cd expense-tracker
```

### 2 · Configure & run the backend

```bash
npm install
```

Create a `.env` file in the project root (or `Backend/.env` matching `Backend/config/env.js`):

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/expense-tracker
JWT_SECRET=<your-strong-jwt-secret>
```

Start the backend server:

```bash
npm run dev
# or
npm start
```

### 3 · Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open the local Vite URL (typically **http://localhost:5173**).

### 4 · Run tests & linters

```bash
# Backend Jest test suite (from repo root)
npm test

# Frontend ESLint & production build check
cd frontend
npm run lint
npm run build
```

### 5 · Try the full loop 🎮
1. **Register** an account and log in.
2. Add a few transactions on the **Dashboard** and switch months using the **MonthPicker** to see `SpendingChart` update.
3. Open **Budgets** and set a monthly limit for a category to track your progress.
4. Go to **Import** and upload `frontend/public/sample_statement.csv` (or `Backend/sample_statement.csv`) to see automatic categorization in action.
5. Open **Groups**, create a group, log a few split expenses with **GroupExpenseModal**, and view the simplified settlement plan.

---

## 📂 Project Structure

```text
expense-tracker/
├── .github/
│   └── workflows/
│       └── ci.yml                              # GitHub Actions CI pipeline
├── Backend/
│   ├── config/                                 # db.js, env.js
│   ├── controllers/                            # auth, budget, category, group, import, transaction
│   ├── middlewares/                            # authMiddleware.js, validate.js, ErrorHandler.js
│   ├── models/                                 # User, Transaction, Category, Budget, Group, GroupExpense, MerchantRule
│   ├── postman/                                # ExpenseTracker.postman_collection.json
│   ├── routes/                                 # auth, budget, category, group, import, summary, transaction
│   ├── tests/                                  # setup, auth, budgets, import, simplifyDebts, transactions
│   ├── utils/                                  # ApiError, ApiResponse, asyncHandler, categorizer, simplifyDebts
│   ├── validators/                             # schemas.js
│   ├── app.js                                  # Express app configuration
│   ├── constants.js                            # Shared constants
│   ├── sample_statement.csv                    # Sample CSV for testing imports
│   └── server.js                               # Server entry point
├── frontend/
│   ├── public/
│   │   └── sample_statement.csv                # Downloadable sample CSV
│   ├── src/
│   │   ├── api/                                # axiosInstance.js
│   │   ├── assets/                             # finance_panel.png
│   │   ├── components/                         # AppNav, BudgetModal, ConfirmDialog, GroupExpenseModal,
│   │   │                                       # MonthPicker, ProtectedRoute, SpendingChart, TransactionModal
│   │   ├── context/                            # AuthContext.jsx
│   │   ├── pages/                              # dashboard, Budgets, Groups, GroupDetail, Import, login, register
│   │   ├── App.jsx                             # App routing & layout
│   │   └── main.jsx                            # React entry point
│   ├── eslint.config.js
│   ├── package.json
│   └── vite.config.js
├── jest.config.js                              # Jest test configuration
└── package.json                                # Root backend dependencies & scripts
```

---

## 🗄️ Data Model

| Collection | Model File | Purpose |
|---|---|---|
| `users` | `User.model.js` | User accounts, credentials, and profile metadata |
| `transactions` | `Transaction.model.js` | Individual income and expense entries linked to users and categories |
| `categories` | `Category.model.js` | Default and custom spending/income categories |
| `budgets` | `Budget.model.js` | Monthly spending targets per category for each user |
| `groups` | `Group.model.js` | Shared expense groups and member lists |
| `groupexpenses` | `GroupExpense.model.js` | Shared expenses with payer info and per-member split details |
| `merchantrules` | `MerchantRule.model.js` | Learned merchant-to-category mappings used by `categorizer.js` |

---

## 🧪 Engineering Notes

- **Why a dedicated `simplifyDebts.js` utility?** Keeping debt simplification as a pure, isolated utility makes it easy to unit-test edge cases (`simplifyDebts.test.js`) independently of HTTP routes or database state.
- **Why combine `categorizer.js` with `MerchantRule`?** Static keyword lists cover common merchants out of the box, while persisted `MerchantRule` documents let the app adapt to each user's recurring local vendors over time.
- **Why `ApiResponse`, `ApiError`, and `asyncHandler`?** Standardizing every controller around the same response envelope and error class keeps frontend error handling predictable and eliminates repetitive `try/catch` boilerplate.
- **Why CSS Modules on the frontend?** Co-locating `*.module.css` files alongside each page and component keeps styles scoped without global class collisions.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, CSS Modules, Axios |
| Backend | Node.js, Express, JWT Authentication |
| Database | MongoDB + Mongoose |
| Testing & QA | Jest, ESLint, Postman Collection |
| CI/CD | GitHub Actions (`.github/workflows/ci.yml`) |

---

## 👤 Author

**Taha Kotawala** — built end-to-end, from the Express/MongoDB backend and debt-simplification engine to the React dashboard.

<div align="center">
⭐ *If a full-stack expense tracker with smart CSV imports, budgeting, and group debt simplification sounds useful, star the repo.*
</div>
