# System Architecture and Design

Architecture and design of the Financial Ledger & Digital Wallet (SE-2). It shows how the requirements in the SRS are built in the code at release v0.1.0 (plus the fixes in PR #52). Decisions are explained in the ADRs (`docs/adr/`). Requirement-to-code links are in [traceability.md](traceability.md).

All diagrams are written in Mermaid, so GitHub draws them and they stay in version control next to the code. Obsidian draws them too.

| # | Diagram | UML / type | Section |
| --- | --- | --- | --- |
| 1 | System context | Context diagram | 2.1 |
| 2 | Deployment | UML deployment | 2.2 |
| 3 | Use cases | UML use case | 3 |
| 4 | Backend components and layers | UML component | 4.1 |
| 5 | Backend modules | UML class | 4.2 |
| 6 | Frontend pages and modules | UML component | 4.3 |
| 7 | Database | ER diagram | 5 |
| 8 | Idempotent transfer | UML sequence | 6.1 |
| 9 | Two concurrent transfers | UML sequence | 6.2 |
| 10 | Reversal | UML sequence | 6.3 |
| 11 | Reconciliation | UML activity | 6.4 |
| 12 | Login with optional 2FA | UML sequence | 6.5 |
| 13 | Login request lifecycle | UML state machine | 7.1 |
| 14 | Idempotency key lifecycle | UML state machine | 7.2 |

## 1. Goals and constraints

| Goal | How the design meets it | Requirements |
| --- | --- | --- |
| Money is never created, lost or double-charged | Double-entry ledger, one database transaction per money movement, idempotency keys | FR-1.3, FR-2, NFR-4 |
| Correct under parallel requests | Every money write takes the SQLite write lock first (`BEGIN IMMEDIATE`), WAL mode, busy timeout | FR-3, ADR-0002 |
| Tamper-evident history | Triggers block `UPDATE` and `DELETE` on `transactions`, `ledger_entries`, `audit_log`; mistakes fixed by reversals | FR-4, ADR-0003 |
| Provable consistency | Read-only reconciliation in one snapshot | FR-5 |
| No rounding errors | Integer minor units everywhere, `CHECK (amount_minor > 0)` | NFR-12, TQ-6 |
| Simple to run | One Node.js process, one SQLite file, no other servers | NFR-17, SRS 2.7 |

Constraints: Node.js 22, `better-sqlite3`, React with Vite; the backend uses only Node's own `http` module (no web framework).

## 2. Architecture overview

### 2.1 System context

```mermaid
flowchart LR
    user([Wallet user])
    admin([Administrator])
    dev([Developer / tester])
    agent([AI agent running skills])

    subgraph system [Financial Ledger & Digital Wallet]
        web[React web client<br/>Vite, hash router]
        api[REST API<br/>Node.js http]
        db[(SQLite file<br/>WAL mode)]
    end

    gh[GitHub Actions CI]

    user -- browser --> web
    admin -- browser --> web
    web -- "HTTP + JSON<br/>Bearer token" --> api
    dev -- "curl / tests" --> api
    agent -- "simulate-transfer<br/>local-check" --> api
    api -- better-sqlite3 --> db
    gh -- "tests on every PR" --> api
```

Only the API touches the database. The client never computes balances itself; it shows what the API returns.

### 2.2 Deployment

```mermaid
flowchart TB
    subgraph laptop [Developer laptop or demo machine]
        subgraph browser [Browser]
            spa[Web client<br/>http://localhost:5173]
        end
        subgraph vite [Vite dev server :5173]
            proxy["/api proxy<br/>removes the /api prefix"]
        end
        subgraph node [Node.js 22 process :3000]
            server[backend/src/server.js]
        end
        file[("backend/data/ledger.db<br/>+ -wal and -shm files")]
    end

    spa -- "fetch /api/..." --> proxy
    proxy -- "HTTP /..." --> server
    server -- "read / write" --> file
```

In development Vite forwards `/api/*` to the backend, so the browser sees one origin. For a production build `VITE_API_BASE` points the client at the backend. Tests use `:memory:` databases.

## 3. Use cases

Mermaid has no use-case diagram, so actors are drawn as rounded nodes and use cases as ovals.

```mermaid
flowchart LR
    U([Wallet user])
    A([Administrator])
    D([Developer / AI agent])

    subgraph uc [Use cases]
        R((Register FR-6))
        L((Log in, optional 2FA FR-7))
        AP((Approve / deny a login FR-7.2))
        B((View balance and history FR-8))
        CSV((Download CSV statement FR-8.4))
        T((Send money FR-2, FR-3))
        N((Read notifications FR-10))
        F((Create and fund wallets FR-1.4))
        RV((Reverse a transfer FR-4))
        RC((Reconcile the ledger FR-5))
        M((Monitor users, wallets,<br/>transactions, audit log FR-9))
        OFF((Turn off a user's 2FA))
        SIM((Run simulate-transfer SK-1))
        LC((Run local-check SK-2))
    end

    U --- R
    U --- L
    U --- AP
    U --- B
    U --- CSV
    U --- T
    U --- N
    A --- L
    A --- F
    A --- RV
    A --- RC
    A --- M
    A --- OFF
    D --- SIM
    D --- LC
```

## 4. Software design

### 4.1 Backend components and layers

```mermaid
flowchart TB
    subgraph entry [Entry]
        server["server.js<br/>opens DB, runs migrations, listens"]
        app["app.js<br/>createApp: registers every route"]
    end

    subgraph http [HTTP layer: backend/src/http]
        router["router.js<br/>match route, parse JSON,<br/>one error format"]
        auth["auth.js<br/>requireUser, requireAdmin"]
        validate["validate.js, account-input.js<br/>parse and check every input"]
        errors["errors.js<br/>HttpError"]
        csv["csv.js"]
    end

    subgraph routes [Routes: backend/src/routes]
        rUsers[users.js]
        rWallets[wallets.js]
        rTransfers[transfers.js]
        rAdmin[admin.js]
        rAuth[auth.js]
        rReg[registration.js]
        rHist[history.js]
        rNotif[notifications.js]
    end

    subgraph services [Services: backend/src/services<br/>all business rules and SQL]
        sTransfers[transfers.js]
        sReversals[reversals.js]
        sReconcile[reconcile.js]
        sWallets[wallets.js]
        sSystem[system.js]
        sUsers[users.js]
        sReg[registration.js]
        sAuth[auth.js]
        sHist[history.js]
        sNotif[notifications.js]
        sAdmin[admin.js]
    end

    subgraph data [Data: backend/src/db]
        conn["connection.js<br/>WAL, foreign_keys, busy_timeout"]
        migrate["migrate.js<br/>migrations/001..004.sql"]
        sqlite[(SQLite)]
    end

    server --> app --> router
    router --> routes
    routes --> auth
    routes --> validate
    routes --> services
    services --> errors
    services --> conn
    migrate --> sqlite
    conn --> sqlite
```

Rules of the layering:
- **Routes** only read the request, call `requireUser` / `requireAdmin`, validate input and call one service function. They contain no SQL.
- **Services** hold the business rules and all SQL (parameterized only, NFR-11). Every money movement is one `db.transaction(...).immediate()` call.
- **The database** enforces the rules a bug must never break: positive amounts, non-negative user balances, one wallet per currency, one reversal per transaction, append-only tables.

### 4.2 Backend modules (UML class diagram)

Each JavaScript module is drawn as a class with its exported functions. Arrows show "uses".

```mermaid
classDiagram
    direction LR
    class TransfersService {
        +hashTransferRequest(fields) string
        +createTransfer(db, input) status_body
        +getTransfer(db, input) Transfer
    }
    class ReversalsService {
        +reverseTransfer(db, adminId, transferId, note) status_body
    }
    class ReconcileService {
        +reconcileLedger(db, adminId) Report
    }
    class WalletsService {
        +createWallet(db, input) Wallet
        +createWalletAs(db, actor, input) Wallet
        +fundExistingWallet(db, adminId, walletId, amountMinor)
        +getWallet(db, id) Wallet
        +listWallets(db, filter) Wallet[]
        +getLedger(db, walletId, page) Entries
        -fundWallet(db, walletId, currency, amount)
    }
    class SystemService {
        +SYSTEM_EMAIL
        +getSystemWallet(db, currency) Wallet
    }
    class AuthService {
        +login(db, accountNumber, password, ip)
        +pollLoginRequest(db, id, pollToken)
        +decideLoginRequest(db, input)
        +authenticate(db, token) User
        +logout(db, token)
        +setTwoFactor(db, userId, enabled)
        +writeAudit(db, event)
        -reserveLoginAttempt(db, accountNumber, ip)
    }
    class RegistrationService {
        +registerUser(db, input) User_Wallet
    }
    class HistoryService {
        +listOwnWallets(db, userId)
        +getOwnWallet(db, userId, id)
        +getHistory(db, userId, walletId, page)
        +getStatementCsv(db, userId, walletId)
    }
    class NotificationsService {
        +listNotifications(db, filter)
        +markRead(db, userId, id)
        +markAllRead(db, userId)
        +notifyTransferCompleted(db, transfer)
        +notifyTransferFailed(db, attempt)
    }
    class AdminService {
        +listAdminUsers(db, filter)
        +listAdminWallets(db, filter)
        +listAdminTransactions(db, filter)
        +listAuditLog(db, filter)
        +disableTwoFactorForUser(db, adminId, userId)
    }
    class HttpError {
        +status int
        +code string
        +message string
    }

    TransfersService ..> NotificationsService
    TransfersService ..> HttpError
    ReversalsService ..> AuthService : writeAudit
    ReconcileService ..> AuthService : writeAudit
    WalletsService ..> SystemService
    WalletsService ..> AuthService : writeAudit
    RegistrationService ..> WalletsService
    AuthService ..> NotificationsService
    AdminService ..> AuthService : writeAudit
```

### 4.3 Frontend pages and modules

```mermaid
flowchart TB
    main[main.jsx] --> App[App.jsx<br/>Shell + PAGES map]
    App --> AuthP["auth.jsx<br/>AuthProvider: token and user"]
    App --> NotifP["lib/notifications.jsx<br/>NotificationsProvider, polls every 15 s"]
    App --> route["lib/route.js<br/>hash router, resolveRoute"]

    subgraph public [Public pages]
        Home[Home]
        Register[Register]
        Login[Login]
    end
    subgraph user [User pages]
        Dashboard[Dashboard]
        Transfer[Transfer]
        History[History]
        Notifications[Notifications]
        Security[Security]
        Bell[NotificationBell]
    end
    subgraph admin [Admin pages, inside AdminLayout]
        Reconcile[Reconcile]
        Users[Users]
        Wallets[Wallets]
        Transactions[Transactions]
        Requests[Login requests]
        Audit[Audit log]
    end

    route --> public
    route --> user
    route --> admin

    public --> client
    user --> client
    admin --> client
    client["api/client.js<br/>the only module that calls fetch;<br/>newIdempotencyKey()"]
    money["lib/money.js<br/>minor units to display text"]
    errorsF["lib/errors.js<br/>API error code to message"]
    user --> money
    user --> errorsF
    client -- "HTTP /api/*" --> API[(REST API)]
```

`resolveRoute` sends visitors who are not logged in to `/login` and non-admins away from `/admin/*`. The server checks the same rules again (NFR-9), so the client-side check is only for convenience.

## 5. Database design (ER diagram)

```mermaid
erDiagram
    users ||--o{ wallets : owns
    users ||--o{ sessions : "logs in with"
    users ||--o{ login_requests : "asks for"
    users ||--o{ notifications : receives
    users |o--o{ audit_log : "acts in"
    users ||--o{ idempotency_keys : "sends with"
    wallets ||--o{ ledger_entries : "is changed by"
    transactions ||--|{ ledger_entries : "has 2"
    transactions |o--o| transactions : reverses

    users {
        INTEGER id PK
        TEXT name
        TEXT email UK
        TEXT mobile UK "normalised, nullable"
        TEXT password_hash "scrypt, nullable"
        TEXT role "user or admin"
        INTEGER two_factor_enabled "0 or 1"
        TEXT created_at
    }
    wallets {
        INTEGER id PK
        INTEGER user_id FK
        TEXT account_number UK "12 digits, SYS-INR for system"
        TEXT currency "3 upper-case letters"
        TEXT kind "user or system"
        INTEGER balance_minor "user wallets >= 0"
        TEXT created_at
    }
    transactions {
        INTEGER id PK
        TEXT type "transfer, reversal, initial_funding"
        INTEGER reverses_id FK,UK "only for reversal"
        TEXT note
        TEXT created_at
    }
    ledger_entries {
        INTEGER id PK
        INTEGER transaction_id FK
        INTEGER wallet_id FK
        TEXT direction "DEBIT or CREDIT"
        INTEGER amount_minor "> 0"
        TEXT created_at
    }
    idempotency_keys {
        INTEGER user_id PK
        TEXT key PK
        TEXT request_hash "SHA-256"
        TEXT status "in_progress or completed"
        INTEGER response_code
        TEXT response_body "JSON"
        TEXT created_at
    }
    sessions {
        TEXT token_hash PK "SHA-256 of token"
        INTEGER user_id FK
        TEXT created_at
        TEXT expires_at "8 hours"
    }
    login_requests {
        INTEGER id PK
        INTEGER user_id FK
        TEXT status "PENDING APPROVED DENIED EXPIRED"
        TEXT poll_token_hash
        INTEGER session_issued "0 or 1"
        TEXT created_at
        TEXT expires_at "2 minutes"
        TEXT decided_at
    }
    login_attempts {
        INTEGER id PK
        TEXT account_number
        TEXT ip
        TEXT created_at
    }
    notifications {
        INTEGER id PK
        INTEGER user_id FK
        TEXT kind
        TEXT message "never a secret"
        TEXT read_at
        TEXT created_at
    }
    audit_log {
        INTEGER id PK
        TEXT event
        INTEGER actor_user_id FK
        TEXT subject
        TEXT detail
        TEXT created_at
    }
    schema_migrations {
        TEXT name PK
        TEXT applied_at
    }
```

### 5.1 Integrity rules in the database

| Rule | Where | Requirement |
| --- | --- | --- |
| Amounts are positive integers | `ledger_entries.amount_minor CHECK (> 0)` | DB-1, NFR-12 |
| A user wallet never goes below zero; the system wallet may | `wallets CHECK (kind = 'system' OR balance_minor >= 0)` | Business rule 6.2 |
| One wallet per user and currency | `UNIQUE (user_id, currency)` | FR-1.2, FR-1.5 |
| A reversal points at exactly one transaction, at most once | `reverses_id UNIQUE`, `CHECK ((type = 'reversal') = (reverses_id IS NOT NULL))` | FR-4.2, FR-4.3 |
| Ledger, transactions and audit log are append-only | Six `BEFORE UPDATE / DELETE` triggers that `RAISE(ABORT)` | FR-4.1, DB-2, FR-9.5 |
| Idempotency keys belong to one user | `PRIMARY KEY (user_id, key)` (migration 004) | FR-2, ADR-0001, D-09 |
| Foreign keys enforced, WAL, busy timeout 5 s | `connection.js` pragmas | DB-3, FR-3.4 |

### 5.2 The system wallet

Money enters the system only through **initial funding**: a transaction that DEBITs the system wallet `SYS-<currency>` (owned by the internal user `system@ledger.internal`) and CREDITs the user's wallet. The system wallet may be negative, so the sum of all wallet balances is always exactly zero, which is what reconciliation checks (NFR-4).

### 5.3 Migrations

| File | Adds |
| --- | --- |
| `001_core.sql` | users, wallets, transactions, ledger_entries, idempotency_keys, append-only triggers |
| `002_auth.sql` | password_hash, role, two_factor_enabled; login_requests, sessions, audit_log (append-only), notifications |
| `003_registration.sql` | users.mobile with a partial unique index |
| `004_security_fixes.sql` | login_attempts; idempotency_keys rebuilt with `(user_id, key)` key |

`migrate.js` applies each new file once, in name order, each in its own transaction, and records it in `schema_migrations`.

## 6. Dynamic behaviour

### 6.1 Idempotent transfer (FR-2)

```mermaid
sequenceDiagram
    autonumber
    actor U as User (web client)
    participant R as routes/transfers.js
    participant S as services/transfers.js
    participant DB as SQLite

    U->>R: POST /transfers<br/>Authorization: Bearer token<br/>Idempotency-Key: k1<br/>{from, to, amount_minor, note}
    R->>R: requireUser, check key format,<br/>validate body (NFR-7)
    R->>S: createTransfer(userId, k1, ...)
    S->>S: requestHash = SHA-256(canonical JSON)
    S->>DB: BEGIN IMMEDIATE (write lock)
    S->>DB: find sender wallet, owner = user?
    S->>DB: SELECT idempotency_keys WHERE user_id, key = k1
    alt key not seen
        S->>DB: receiver exists, not same wallet,<br/>same currency, balance >= amount
        S->>DB: INSERT transactions (transfer)
        S->>DB: INSERT ledger_entries DEBIT sender, CREDIT receiver
        S->>DB: UPDATE both wallet balances
        S->>DB: INSERT 2 notifications (FR-10.1)
        S->>DB: INSERT idempotency_keys (k1, hash, 201, body)
        S->>DB: COMMIT
        S-->>U: 201 Created + transfer
    else same key, same hash (retry)
        S->>DB: COMMIT (nothing written)
        S-->>U: stored 201 + same transfer (no money moved)
    else same key, different hash
        S->>DB: ROLLBACK
        S-->>U: 409 IDEMPOTENCY_KEY_REUSED
    end
    Note over S,DB: A business-rule failure (e.g. INSUFFICIENT_FUNDS) rolls back,<br/>stores no key, and notifies only the sender (FR-10.2).
```

### 6.2 Two concurrent transfers from the same wallet (FR-3)

Wallet A holds 1000.00. Two requests of 600.00 arrive at the same time (this is exactly what simulate-transfer step 4 and `concurrency.test.js` do).

```mermaid
sequenceDiagram
    autonumber
    participant C1 as Request 1 (600.00)
    participant C2 as Request 2 (600.00)
    participant DB as SQLite (WAL, busy_timeout 5 s)

    par sent together
        C1->>DB: BEGIN IMMEDIATE
    and
        C2->>DB: BEGIN IMMEDIATE
    end
    DB-->>C1: write lock granted
    DB-->>C2: busy, waits (busy_timeout)
    C1->>DB: read A = 1000.00, 1000.00 >= 600.00
    C1->>DB: DEBIT A 600.00, CREDIT B 600.00, A = 400.00
    C1->>DB: COMMIT, lock released
    DB-->>C2: write lock granted
    C2->>DB: read A = 400.00, 400.00 < 600.00
    C2->>DB: ROLLBACK
    Note over C1: 201 Created
    Note over C2: 422 INSUFFICIENT_FUNDS
```

Because the balance is read *after* the lock is taken, two requests can never both see 1000.00. If the lock is not free within 5 seconds the API answers `503 DATABASE_BUSY`, and the client may retry with the same key safely.

### 6.3 Reversal (FR-4)

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrator
    participant R as routes/admin.js
    participant S as services/reversals.js
    participant DB as SQLite

    A->>R: POST /transfers/42/reverse {note}
    R->>R: requireAdmin (401 / 403 otherwise)
    R->>S: reverseTransfer(adminId, 42, note)
    S->>DB: BEGIN IMMEDIATE
    S->>DB: transfer 42 exists and type = transfer?
    S->>DB: already reversed? (reverses_id = 42)
    alt not found
        S-->>A: 404 TRANSFER_NOT_FOUND
    else already reversed
        S-->>A: 409 ALREADY_REVERSED
    else receiver balance < amount
        S->>DB: ROLLBACK
        S-->>A: 422 INSUFFICIENT_FUNDS
    else ok
        S->>DB: INSERT transactions (reversal, reverses_id = 42)
        S->>DB: DEBIT original receiver, CREDIT original sender
        S->>DB: UPDATE both balances
        S->>DB: INSERT audit_log TRANSFER_REVERSED (FR-9.5)
        S->>DB: COMMIT
        S-->>A: 201 Created + reversal
    end
    Note over DB: Transfer 42 and its entries are never changed (triggers).
```

### 6.4 Reconciliation (FR-5)

```mermaid
flowchart TD
    start([GET /admin/reconcile]) --> role{Administrator?}
    role -- no --> deny[401 / 403]
    role -- yes --> snap[Open one read transaction<br/>consistent snapshot]
    snap --> c1[Sum all CREDIT and all DEBIT entries]
    c1 --> c2[For every wallet: stored balance_minor<br/>vs. credits minus debits of its entries]
    c2 --> c3[For every transaction: credits = debits?]
    c3 --> ok{Totals equal AND<br/>no wallet mismatch AND<br/>no unbalanced transaction?}
    ok -- yes --> pass[status PASS]
    ok -- no --> fail[status FAIL<br/>list every mismatch]
    pass --> audit[audit_log ADMIN_RECONCILE]
    fail --> audit
    audit --> resp([200 + report with totals])
```

Reconciliation never writes to the ledger or the wallets and never repairs data (business rule 6.2).

### 6.5 Login with optional 2FA (FR-7, ADR-0005)

```mermaid
sequenceDiagram
    autonumber
    actor B as New browser
    actor O as Owner's open session
    participant API as routes/auth.js + services/auth.js
    participant DB as SQLite

    B->>API: POST /auth/login {account_number, password}
    API->>DB: count recent login_attempts (per account+IP, per IP, per account)
    alt too many
        API-->>B: 429 TOO_MANY_ATTEMPTS
    end
    API->>DB: record attempt BEFORE checking the password (D-07)
    API->>API: scrypt verify
    alt wrong password
        API->>DB: audit LOGIN_FAILED
        API-->>B: 401
    else 2FA off
        API->>DB: delete attempt, INSERT sessions (token hash)
        API-->>B: 200 {token}
    else 2FA on
        API->>DB: INSERT login_requests PENDING (expires in 2 min)
        API->>DB: INSERT notification for the owner
        API-->>B: 202 {request id, poll token}
        loop every few seconds
            B->>API: POST /auth/login-requests/:id/poll {poll token}
            API-->>B: PENDING
        end
        O->>API: GET /auth/login-requests
        O->>API: POST /auth/login-requests/:id/approve
        API->>DB: status APPROVED
        B->>API: POST /auth/login-requests/:id/poll
        API->>DB: session_issued = 1, INSERT sessions
        API-->>B: APPROVED {token} (handed out once)
    end
```

If the owner has no open session, an administrator can approve or deny the request (`/admin/login-requests/:id/approve|deny`) or turn the user's 2FA off.

## 7. State machines

### 7.1 Login request (FR-7.1 to FR-7.4)

```mermaid
stateDiagram-v2
    [*] --> PENDING : correct password, 2FA on
    PENDING --> APPROVED : owner or admin approves
    PENDING --> DENIED : owner or admin denies (audited)
    PENDING --> EXPIRED : 2 minutes pass (audited)
    APPROVED --> SessionIssued : first poll from the same browser
    SessionIssued --> [*]
    DENIED --> [*]
    EXPIRED --> [*]
```

### 7.2 Idempotency key for one user (FR-2)

```mermaid
stateDiagram-v2
    [*] --> Unused
    Unused --> Unused : transfer refused (no key stored, retry allowed)
    Unused --> Completed : transfer committed, response stored
    Completed --> Completed : same body, replay stored response
    Completed --> Completed : different body, 409 conflict
```

The `in_progress` status exists in the schema but is not used: because the key is stored inside the same `BEGIN IMMEDIATE` transaction as the money, no other request can see a half-finished key.

## 8. API design

All failures use one format: `{ "error": { "code": "INSUFFICIENT_FUNDS", "message": "..." } }`. Amounts are integers in minor units. Protected routes need `Authorization: Bearer <token>`.

| Area | Method and path | Who | Requirement |
| --- | --- | --- | --- |
| Health | `GET /health` | anyone | SK-2 |
| Registration | `POST /auth/register` | anyone | FR-6 |
| Login | `POST /auth/login`, `POST /auth/login-requests/:id/poll`, `GET /auth/me`, `POST /auth/logout` | anyone / user | FR-7 |
| 2FA | `POST /auth/two-factor`, `GET /auth/login-requests`, `POST /auth/login-requests/:id/approve`, `.../deny` | user | FR-7 |
| Users | `POST /users`, `GET /users`, `GET /users/:id` | admin | FR-1.1 |
| Wallets | `POST /wallets` (a user opens their own wallet; an admin opens and funds one for anyone) | user / admin | FR-1.2, FR-1.4 |
| Wallets (admin view) | `GET /wallets`, `GET /wallets/:id`, `GET /wallets/:id/ledger` | admin | FR-1, FR-4.4 |
| Own data | `GET /me/wallets`, `GET /me/wallets/:id`, `GET /me/wallets/:id/history`, `GET /me/wallets/:id/statement.csv` | user | FR-8 |
| Transfers | `POST /transfers` (`Idempotency-Key` header), `GET /transfers/:id` | user | FR-2, FR-3 |
| Reversal | `POST /transfers/:id/reverse` | admin | FR-4 |
| Reconcile | `GET /admin/reconcile` | admin | FR-5 |
| Admin | `GET /admin/users`, `/admin/wallets`, `/admin/transactions`, `/admin/audit-log`, `/admin/login-requests`; `POST /admin/login-requests/:id/approve`, `.../deny`, `/admin/wallets/:id/fund`, `/admin/users/:id/disable-two-factor` | admin | FR-9 |
| Notifications | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` | user | FR-10 |

### 8.1 Differences from the SRS (to fix in the SRS or the code)

| SRS says | Code does | Suggested action |
| --- | --- | --- |
| `POST /auth/login/:id/decision` | `POST /auth/login-requests/:id/approve` and `.../deny` | Update the SRS table |
| `GET /admin/requests` | `GET /admin/login-requests` | Update the SRS table |
| `GET /transactions`, `GET /transactions/:id` | `GET /me/wallets/:id/history`, `GET /transfers/:id`, `GET /admin/transactions` | Update the SRS table |
| CORS allows only the frontend origin (3.3) | No CORS headers; in development the Vite proxy gives one origin | Add an ADR, or add the header |
| Rate limiting on all endpoints, stricter on login (3.3, NFR-11) | Rate limit on login only | Add an ADR, or add a limit |
| ESLint, Prettier, gitleaks (NFR-8, NFR-15) | Own `lint.mjs` and `scan-secrets.mjs` | ADR-0006 (open, see DEV_PLAN T-4.8) |
| Provider interface for notifications (SE-6, SRS 3.2) | Notifications written directly by `services/notifications.js` | Note in an ADR that release 1.0 has only the in-app channel |

## 9. Security design

| Threat | Protection | Requirement |
| --- | --- | --- |
| Password theft from the database | scrypt with salt; sessions stored as SHA-256 of the token | FR-6.2, NFR-8 |
| Guessing passwords | Attempts counted before the check, per account+IP, per IP and per account in a 10-minute window | NFR-11, D-07, D-08 |
| A user reading others' data | Every user route filters by `user_id`; foreign transfer IDs give 404 | NFR-10, FR-8.3 |
| A user calling admin routes | `requireAdmin` on the server for every admin route | NFR-9, D-05 |
| SQL injection | Prepared statements only | NFR-11 |
| Negative or fractional amounts | `parseAmountMinor` (positive safe integers) and `CHECK (amount_minor > 0)` | NFR-7 |
| Reading another user's stored transfer answer | Idempotency keys scoped to the user; ownership checked before the key lookup | FR-2, D-09 |
| Secrets in notifications or logs | Notification texts contain no tokens or hashes; failed-login audit stores the account number only | FR-10.3 |

## 10. Decisions

| ADR | Decision |
| --- | --- |
| [ADR-0001](adr/0001-idempotent-transfers-with-request-hash.md) | Idempotency key stored with a hash of the request and the response |
| [ADR-0002](adr/0002-serialise-transfers-with-begin-immediate.md) | Serialise money writes with `BEGIN IMMEDIATE` in WAL mode |
| [ADR-0003](adr/0003-reversal-transactions.md) | Corrections are reversal transactions, never edits |
| [ADR-0004](adr/0004-traceability-matrix-in-the-repo.md) | Traceability matrix kept in the repository |
| [ADR-0005](adr/0005-optional-2fa-with-approval-from-an-open-session.md) | Optional 2FA approved from an already open session |

Brain notes behind the design: [[double-entry-bookkeeping]], [[idempotency-keys]], [[sqlite-wal-and-write-locking]], [[immutable-ledger-and-reversals]], [[session-management]], [[integer-minor-units]].
