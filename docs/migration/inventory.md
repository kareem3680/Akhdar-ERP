# Legacy inventory (Express + Mongoose)

Source: `src/legacy/` (commit `e0c47d9`). This inventory is the input to the schema design (`schema.md`), the Express → Nest equivalence table (`equivalence.md`) and the per-module cutover log (`cutover-log.md`).

## 1. Routes

The complete, machine-readable route table is frozen in [`test/contract/legacy-routes.json`](../../test/contract/legacy-routes.json) (187 routes: method, path, authentication, allowed roles, legacy handler). It was extracted from the legacy routers, including the customer router that is also mounted under `/api/v1/organizations/:organizationId/customers` (`mergeParams: true`). The route contract test (`test/contract/routes.e2e-spec.ts`) asserts every entry against the NestJS app.

| Prefix | Legacy module | Routes | Auth / roles (legacy `protect` + `allowedTo`) |
| --- | --- | --- | --- |
| `/api/v1/auth` | identity | signUp, logIn, refresh (public); logout (auth) | |
| `/api/v1/updatePassword` | identity | PATCH `/` | auth |
| `/api/v1/forgetPassword` | identity | sendResetCode, resendResetCode, verifyResetCode (POST), resetPassword (PUT) | public |
| `/api/v1/adminDashboard` | identity | list, create, get, update role, activate, deactivate | admin |
| `/api/v1/userDashboard` | identity | getMyData, updateMyData | auth |
| `/api/v1/organizations` | organization | CRUD (+ nested customers) | list/get: auth; create/update: admin, employee, CEO; delete: admin, CEO |
| `/api/v1/departments` | organization | CRUD, `stats/overview` | CEO, admin |
| `/api/v1/employees` | organization | CRUD, activate, documents (Google Drive PDF upload) | CEO, admin |
| `/api/v1/attendances` | organization | list, today, month, day/:day, check-in, check-out | list: auth; check-in/out: admin, employee |
| `/api/v1/representatives` | organization | CRUD, stats | admin, CEO |
| `/api/v1/customers` | customer | CRUD, soft delete, add/remove organization | list/get: auth; write: admin, employee; delete: admin |
| `/api/v1/categories` | product | CRUD | list: auth; get: **public**; write: admin |
| `/api/v1/products` | product | CRUD, by category, image upload (Cloudinary) | list: auth; get: **public**; write: admin |
| `/api/v1/inventories` | inv | CRUD (avatar upload) | admin, CEO |
| `/api/v1/stocks` | inv | create/list/get/update/delete stock, stock-in from purchase order, stock-out for sale order | admin, CEO |
| `/api/v1/suppliers` | inv | CRUD, soft delete, organization links | admin, CEO |
| `/api/v1/stock-transfers` | inv | create, list, transfer document | admin, CEO |
| `/api/v1/mobile-stocks` | inv | CRUD | admin, CEO |
| `/api/v1/purchase-orders` | purchase | CRUD, status lists, approve/ship/deliver/cancel | reads: auth; writes: admin, employee; delete: admin |
| `/api/v1/purchase-invoices` | purchase | create from order, CRUD | admin, CEO |
| `/api/v1/purchase-invoice-payments` | purchase | pay, list, stats | admin, CEO |
| `/api/v1/sale-orders` | sales | CRUD, status lists, approve/ship/deliver/cancel | reads: auth; writes: admin, employee; delete: admin |
| `/api/v1/sale-invoices` | sales | create from order, CRUD, record payment | reads: auth; writes: admin, employee; delete: admin |
| `/api/v1/sale-orders-in-trip` | sales | list, create for trip, get | admin, CEO |
| `/api/v1/accounts`, `/journals`, `/journal-entries` | accounting | chart of accounts, journals, entries (post) | admin, CEO |
| `/api/v1/loans`, `/loan-installments` | accounting | loans, approve, summary; installments, overdue, pay | admin, CEO |
| `/api/v1/payrolls` | accounting | list, update, pay, employee history | admin, CEO |
| `/api/v1/trips`, `/trip-invoices` | accounting | trips CRUD, complete; trip invoices | admin, CEO |
| `/api/v1/stats` | stats | current stats, history | admin, CEO |
| `GET /` | app | welcome message | public |

Legacy quirks recorded in the route table:

- `PATCH /api/v1/attendances/:id` ends in validation middleware with no handler, so Express falls through to the 404 handler; `DELETE /api/v1/attendances/:id` has only `protect` + `allowedTo` and never answers. Neither is registered in NestJS: both answer the legacy 404 body. Marked `registered: false` in the route table.
- `GET /api/v1/products/:id` and `GET /api/v1/categories/:id` are public (no `protect`).
- Route order matters in Express: static segments (`/status/draft`, `/stats/overview`, `/overdue`, `/today`, `/month`) are declared before `/:id` in every router; the NestJS controllers keep that order.

### Cross-cutting HTTP behaviour

| Concern | Legacy | Notes |
| --- | --- | --- |
| Body parsing | `express.json({ limit: '350kb' })` | |
| Security headers | `helmet()` | |
| Parameter pollution | `hpp()` | |
| NoSQL injection | `mongo-sanitize` on body/params/query | Not applicable to SQL with parameterised queries; replaced by validation + TypeORM parameters. |
| HTML sanitising | DOMPurify (jsdom) on every string in body/params/query | Mutates stored data (e.g. `<` in notes). See `equivalence.md` for the decision. |
| Rate limit | `express-rate-limit` 250 requests / 15 min per IP, all routes | |
| Compression | `compression()` | |
| CORS | `origin: '*'` | |
| Trust proxy | `app.set('trust proxy', 1)` | |
| Logging | `morgan('dev')` in development; winston per-module files in `logs/` | |
| Authentication | `protect`: `Authorization: Bearer <jwt>`, HS256 with `JWT_SECRET`, payload `{ userId }`; loads the user; rejects tokens issued before `changedPasswordAt`; 403 for inactive users | |
| Authorization | `allowedTo(...roles)`: `req.user.role` in list, else 403 `🚫 You are not authorized to access this route` | |
| Validation errors | `express-validator`: `400 { errors: [{ type, value, msg, path, location }] }` | |
| Errors | `{ status: 'fail' \| 'error', message }`; development adds `error` and `stack` | |
| Not found | `404 { status: 'fail', message: '🛑 Can not find this route: <url>' }` | |
| Success bodies | per handler: usually `{ message, data }`, lists `{ message, results, data, paginationResult }`, some `{ status: 'success', ... }` | Recorded per module in the cutover log. |

### List query features (`utils/apiFeatures.js`)

`page` (default 1), `limit` (default 10), `sort` (comma list, `-` for descending, default `-createdAt`), `fields` (comma list), `keyword` (case-insensitive regex over every string field of the model), `from`/`to` (range on `createdAt`), `field[gte|gt|lte|lt]=n`, and any other key as an exact-match filter. Response: `results`, `data`, `paginationResult { currentPage, limit, totalDocs, totalPages, next?, prev? }`.

## 2. Mongoose models

All models use `timestamps: true` (`createdAt`, `updatedAt`) unless marked. Identifiers are 24-hex `ObjectId`s, exposed as `id` by the legacy sanitizers.

| Model (collection) | Fields of note | Refs | Indexes / unique | Hooks, virtuals, plugins |
| --- | --- | --- | --- | --- |
| User (`users`) | name 3–30, email (lowercase), phone, password (bcrypt cost 8), changedPasswordAt, passwordResetCode (sha256), passwordResetCodeExpiresAt, passwordResetCodeVerified, lastResetCodeSentAt, resetCodeRequests[Date], active, role enum CEO/admin/employee/customer/supplier (default employee), position, jobId, hireDate, refreshToken (bcrypt hash), refreshTokenExpires | organizations[].organization_id → Organization | email unique, jobId unique | pre-save hash password; `mongoose-sequence` jobId from 100 |
| Organization | tradeName, address, locations[string], country, email (lowercase), phone, website, description, status enum, logo, taxId, industry | userId → User | email unique | pre-save (new): push into owner's `organizations`; virtuals customers, activeCustomers, employeeCount |
| Department | name (lowercase, unique), code (uppercase, generated `XXX###`), description, active, budget, location, color (hex) | manager → Employee, createdBy → User | name unique | pre-save code; virtuals employeeCount, employees |
| Employee | name, avatar, jobTitle, nationalId (14, unique), address, email (unique), phone, birthDate, alternativePhone, workLocation, shift{start,end}, bonus, role enum (admin/manager/HR/employee/CEO/accountant), levelOfExperience enum, employmentType enum, salary ≥ 1, employmentDate, active, employeeId, deletedAt, documents[{fileId, viewLink, downloadLink}] | department → Department, manager → Employee | nationalId, email, employeeId unique; (department, active); role | `mongoose-sequence` employeeId from 1000; manager ≠ self; virtuals experienceInYears, age |
| Attendance | date, checkIn, checkOut, totalHours, overtime, deduction, status enum (absent/present/checked-out/late/leave/holiday), notes, isActive | employee → Employee | (employee, date) unique; date; status; (employee, status); createdAt | |
| Representative | region, territory, commissionRate 0–100, targetSales, currentSales, active | user → User, supervisor → User | | |
| Customer | name, email, phone, currency enum, notes, address, country, city, taxNumber, status, isDeleted (hidden) | organizationId[] → Organization | | pre-find excludes `isDeleted` |
| Category | category (unique) | | category unique | |
| Product | name, code (unique), wholesalePrice, retailPrice, tax, description 5–500, unit, img[string], total | category → Category | code unique | total = unit × wholesalePrice on save and findOneAndUpdate |
| Inventory | name, avatar, location, capacity ≥ 1, description, status enum, contactPhone, isActive | organizationId → Organization, managerId → User | organizationId; name; status | |
| MobileStock | representative (string), capacity, year, name, brand | | | |
| Stock | quantity, minQuantity, maxQuantity, status enum, transactions[{type, quantity, referenceId, referenceType, notes, performedBy, date}], isActive | productId → Product, inventoryId → Inventory, mobileStockId → MobileStock, lastUpdatedBy → User | (productId, inventoryId) unique when inventoryId set; (productId, mobileStockId) unique when mobileStockId set | exactly one of inventoryId/mobileStockId; status from quantity on save |
| StockTransfer | status enum (default delivered), reference (unique, `TR-<ms>-<count+1>`), products[{productId, unit, name, code}], shippingCost, notes | from → Inventory, to → Inventory, toMobileStock → MobileStock, createdBy/approvedBy → User | reference unique | |
| Supplier | name, email, address, phone, taxId, website, contactPerson{name, position, phone, email}, paymentTerms, currency, rating 1–5, notes, status, isDeleted (hidden) | organizationId[] → Organization, createdBy → User | email unique sparse, phone unique sparse, (name, organizationId) | pre-find excludes `isDeleted`; virtuals contactInfo, organizationsCount |
| PurchaseOrder | invoiceNumber (unique), products[{productId, name, quantity, deliveredQuantity, remainingQuantity, wholesalePrice, retailPrice, discount, total, inventoryId}], expectedDeliveryDate (future), currency, status enum (draft/approved/shipped/delivered/canceled/invoiced), notes, totalAmount, isActive | supplierId → Supplier, organizationId → Organization, createdBy → User | invoiceNumber unique | |
| PurchaseInvoice | invoiceNumber (unique), products[{product, code, deliveredQuantity, quantity, wholesalePrice, retailPrice, total, tax, inventory}], paymentStatus, notes, totalPayment, dueDate, status | purchaseOrderId, supplier, organization | invoiceNumber unique | totalPayment = Σ products.total on save |
| InvoicePayment (purchase) | amount, remainingAmount, paymentMethod, paymentDate, notes | supplier, invoice → PurchaseInvoice | | |
| SaleOrder | invoiceNumber (unique), products[{productId, name, code, quantity, wholesalePrice, retailPrice, discount, tax, total, inventoryId}], expectedDeliveryDate (future), currency, status enum, notes, shippingCost, totalAmount, paymentStatus, isActive | customerId, organizationId, createdBy | invoiceNumber unique | |
| SaleInvoice | invoiceNumber (unique, `INV-<year>-<nnnnn>`), products[...], paymentStatus, notes, totalPayment, amountPaid, amountDue, dueDate (future), isActive | saleOrderId, customer, organization, createdBy | invoiceNumber unique | amountDue/paymentStatus derived on save; virtual status |
| SaleOrderInTrip (no timestamps) | orderDate, goods[{product, code, unit, wholesalePrice, discount, total}], orderNumber (random), total | customer → Customer | | orderNumber random on every save |
| Account | name, code (unique, uppercase), amount, type enum, subtype, description, isActive, currency enum | parentAccount → Account | code unique; type; isActive | |
| Journal | name, journalType, code (unique) | | code unique | |
| JournalEntry | lines[{accountId, description, debit, credit}], date, reference, notes, status enum (draft/posted/void) | journalId → Journal | | Σdebit = Σcredit on save |
| Loan | borrowerType (Organization/User), loanAmount, installmentNumber, installmentAmount, interestRate, totalPayable, status enum, startDate, remainingBalance, description | borrower → refPath(borrowerType), createdBy, approvedBy → User | | totals on save; virtuals installments, paidInstallmentsCount |
| LoanInstallment | amount, dueDate, status enum, paymentDate, paymentMethod, notes | loanId → Loan, createdBy → User | (loanId, dueDate); status; dueDate | pending + past due → overdue on save |
| Payroll | overtime, deduction{amount, purpose}, bonus{amount, purpose}, salary, total, date, month, year, status enum, paymentDate, paymentMethod, notes, isActive | employee → Employee, createdBy → User | (employee, date) unique; status; (month, year) | total, month, year on save |
| Trip | driver, location, date, expenseses (sic), sales, status (default `inprogress`), tripNumber (random), products[{product, quantity, price, total, notes, status, returnedQuantity}], totalProductsValue, loadedAt, completedAt | representative → Representative, car → MobileStock | | tripNumber random on create; totals on save |
| TripInvoice (no timestamps) | — | saleOrderId → SaleOrderInTrip | | |
| Stats | totalRevenue, totalExpenses, totalProfit, totalBank, totalReceivable, totalPayable, totalGrossProfit, netProfit, calculatedAt | | | |

## 3. External integrations

| Integration | Legacy implementation | Configuration |
| --- | --- | --- |
| Transactional email | Brevo HTTP API via `axios` (`utils/sendEmail.js`): welcome, password reset code, resend code, loan payment reminders | `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_BRAND_NAME` |
| Images | Cloudinary through multer memory storage (`middlewares/uploadMiddleware.js`): product images, inventory avatar; jpeg/png/gif/webp, 10 MB, 10 files | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Documents | Google Drive (`utils/googleDrive.js`): employee PDF documents, files made readable by anyone with the link; 5 MB, 2 files | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_DRIVE_FOLDER_ID` |
| Scheduled jobs | `node-cron` (`utils/cronJob.js`), in process, every instance | see below |

Scheduled jobs (server time zone): daily attendance records (Mon–Fri 09:00), monthly payrolls (1st 00:00), auto check-out (Mon–Fri 20:00), log-file cleanup (Mon 18:00), overdue installments (daily 00:00), defaulted loans (1st 00:00), payment reminders (daily 09:00), hourly "health" log line.

## 4. Environment variables

| Legacy | Purpose | NestJS equivalent |
| --- | --- | --- |
| `PORT` (default 8000) | HTTP port | `PORT` |
| `NODE_ENV` | mode | `NODE_ENV` |
| `MONGO_URI` | MongoDB | replaced by `DATABASE_URL` or `DB_*` (PostgreSQL) |
| `JWT_SECRET`, `JWT_ACCESS_EXPIRE` (15m), `JWT_REFRESH_EXPIRE` (30d) | tokens | same names |
| `LOG_PATH`, `LOG_LEVEL` | winston files | `LOG_LEVEL` (stdout JSON; no files) |
| `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_BRAND_NAME` | email | see `equivalence.md` (mail) |
| `CLOUDINARY_*` | images | same names |
| `GOOGLE_*` | Drive documents | same names |

The legacy app loaded `config.env` with `dotenv`; that file is not in the repository.

## 5. Mapping

| Legacy model | NestJS module (`src/modules/...`) | TypeORM entity |
| --- | --- | --- |
| User | `identity` | `User` |
| Organization, Department, Employee, Attendance, Representative | `organization` | `Organization`, `Department`, `Employee`, `Attendance`, `Representative` |
| Customer | `customer` | `Customer` |
| Category, Product | `product` | `Category`, `Product` |
| Inventory, MobileStock, Stock, StockTransfer, Supplier | `inventory` | `Inventory`, `MobileStock`, `Stock`, `StockTransaction`, `StockTransfer`, `StockTransferItem`, `Supplier` |
| PurchaseOrder, PurchaseInvoice, InvoicePayment | `purchase` | `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseInvoice`, `PurchaseInvoiceItem`, `PurchaseInvoicePayment` |
| SaleOrder, SaleInvoice, SaleOrderInTrip | `sales` | `SaleOrder`, `SaleOrderItem`, `SaleInvoice`, `SaleInvoiceItem`, `SaleOrderInTrip`, `SaleOrderInTripItem` |
| Account, Journal, JournalEntry, Loan, LoanInstallment, Payroll, Trip, TripInvoice | `accounting` | `Account`, `Journal`, `JournalEntry`, `JournalEntryLine`, `Loan`, `LoanInstallment`, `Payroll`, `Trip`, `TripProduct`, `TripInvoice` |
| Stats | `stats` | `StatsSnapshot` |

Route → controller mapping: one NestJS controller per legacy router file, same path prefix, same methods and paths (see the route table). The cutover log records each controller as it is ported.
