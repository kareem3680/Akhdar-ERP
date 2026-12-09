# Relational schema (MongoDB → PostgreSQL)

The PostgreSQL schema that replaces the 29 Mongoose models listed in `inventory.md`. Entities live beside their feature under `src/modules/<domain>/<feature>/*.entity.ts`; the schema is created only by migrations in `src/database/migrations` (`synchronize` is off). An e2e test (`test/app.e2e-spec.ts`, "no schema drift") fails if the entities and the migrations disagree.

## Conventions

| Topic | Rule |
| --- | --- |
| Names | Tables plural snake_case; columns snake_case through `SnakeNamingStrategy` (`src/shared/database/snake-naming.strategy.ts`); embedded objects become prefixed columns (`shift_start`, `contact_person_email`, `deduction_amount`). Indexes are named `idx_<table>_<columns>`, unique ones `uq_<table>_<columns>`, checks `chk_<table>_<rule>`. |
| Primary keys | `char(24)` ObjectId-format ids (decision D2): migrated rows keep their Mongo `_id`, so URLs and stored references stay valid; new rows get `newObjectId()`. |
| Timestamps | `created_at` / `updated_at` `timestamptz` where the legacy schema had `timestamps: true`. `sale_orders_in_trip` and `trip_invoices` had none and have none. |
| Numbers | Money, quantities and rates are `numeric` (no float rounding), returned to the API as JS numbers by `numericTransformer`. Counters (`job_id`, `employee_id`, `year`, `month`, `installment_number`, `order_number`, `trip_number`) are `integer`. |
| Enums | PostgreSQL enum types. Each type's labels are the legacy schema's enum plus any value the legacy services write outside it (`sale_order_status` includes `pending`). Free-text legacy fields stay `varchar` (`trips.status`, `journals.journal_type`). |
| Embedded arrays | Child tables with `position` (array order), the parent id and `ON DELETE CASCADE`; subdocument `_id`s are kept as row ids. |
| Arrays of references | Join tables with a composite primary key and `ON DELETE CASCADE` on both sides. |
| Arrays of scalars | `varchar[]` (`organizations.locations`, `products.img`), `timestamptz[]` (`users.reset_code_requests`); employee `documents` is `jsonb`. |
| Foreign keys | Every reference is a real FK with an index. Required references are `ON DELETE RESTRICT`; the violation (SQLSTATE 23503) is to be answered with 409 by the global exception filter, added with the first ported module that deletes rows (legacy had no such case, it orphaned the references). Optional references are `ON DELETE SET NULL`. |
| Checks | Only structural rules that the legacy code enforced on every write path: one stock location, the loan borrower matching its type, no employee managing themselves. Value ranges (`min`, `max`) are validated by request DTOs, as legacy validators did. They are not CHECK constraints, because legacy `findOneAndUpdate` calls skipped those validators and existing data may be outside them. |
| Soft delete | Kept as in the legacy app: `customers.is_deleted`, `suppliers.is_deleted` (hidden from default selects), `employees.deleted_at`. |

## Tables

| Legacy model (collection) | Table(s) | Notes |
| --- | --- | --- |
| User (`users`) | `users`, `user_organizations` | `password` → `password_hash` (legacy bcrypt; verified, then rehashed, D6). `refresh_token_hash` stores a SHA-256 of the full token (bcrypt cut tokens at 72 bytes). `job_id` comes from `users_job_id_seq` (starts at 100, like `mongoose-sequence`). `organizations[].organization_id` → `user_organizations`. Adds `password_reset_attempts` for the reset-code attempt limit. |
| Organization (`organizations`) | `organizations` | `user_id` → users RESTRICT. Email unique. |
| Department (`departments`) | `departments` | Name unique. `manager_id` → employees SET NULL (a cycle with `employees.department_id`, resolved in the data migration). |
| Employee (`employees`) | `employees` | National id and email unique. `employee_id` comes from `employees_employee_id_seq` (starts at 1000). `department_id` RESTRICT, `manager_id` self-reference SET NULL. Indexes (department, active) and role kept. |
| Attendance (`attendances`) | `attendances` | Unique (employee, date); indexes on date, status, (employee, status), created_at as in legacy. |
| Representative (`representatives`) | `representatives` | `user_id` RESTRICT, `supervisor_id` → users SET NULL. |
| Customer (`customers`) | `customers`, `customer_organizations` | `organizationId[]` → join table. |
| Category, Product | `categories`, `products` | Category name and product code unique; `products.category_id` RESTRICT. |
| Inventory, MobileStock | `inventories`, `mobile_stocks` | `mobile_stocks.representative` is free text in legacy, not a reference. |
| Stock (`stocks`) | `stocks`, `stock_transactions` | Partial unique indexes (product, inventory) and (product, mobile stock), as in legacy. CHECK: exactly one location. `stock_transactions.reference_id` is polymorphic and has no FK. |
| StockTransfer (`stocktransfers`) | `stock_transfers`, `stock_transfer_items` | Reference unique. |
| Supplier (`suppliers`) | `suppliers`, `supplier_organizations` | Email and phone unique (PostgreSQL allows many NULLs, like the legacy sparse index). |
| PurchaseOrder, PurchaseInvoice | `purchase_orders`, `purchase_order_items`, `purchase_invoices`, `purchase_invoice_items` | Invoice numbers unique. |
| InvoicePayment (`invoicepayments`) | `purchase_invoice_payments` | Payment method enum `cash`/`bank`/`credit` (differs from the shared `payment_method`). |
| SaleOrder, SaleInvoice | `sale_orders`, `sale_order_items`, `sale_invoices`, `sale_invoice_items` | Invoice numbers unique. |
| SaleOrderInTrip (`saleorderintrips`) | `sale_orders_in_trip`, `sale_order_in_trip_goods` | The legacy document does not record its trip; neither does the table (see "Legacy gaps"). |
| Account, Journal, JournalEntry | `accounts`, `journals`, `journal_entries`, `journal_entry_lines` | `accounts.parent_account_id` self-reference SET NULL. Account currency is its own enum (`EGP`, `USD`, `EUR`). |
| Loan, LoanInstallment | `loans`, `loan_installments` | Polymorphic `borrower` (refPath) → `borrower_type` + `borrower_user_id` / `borrower_organization_id`, each a real FK, with a CHECK that the one matching the type is set. Index (loan, due date) kept. |
| Payroll (`payrolls`) | `payrolls` | Unique (employee, date); indexes status and (month, year) kept. |
| Trip, TripInvoice | `trips`, `trip_products`, `trip_invoices` | `expenseses` keeps the legacy spelling (it is part of the API). |
| Stats (`stats`) | `stats_snapshots` | Index on `calculated_at` for "latest snapshot" reads. |

Sequences: `users_job_id_seq` and `employees_employee_id_seq` are owned by their columns. The data migration sets them to the highest migrated value, so the next row continues the legacy counter.

## Behaviour changes caused by the relational model

- **Deleting a referenced row returns 409.** Legacy deletes left dangling references. Example: deleting an organization that still has purchase or sale orders, invoices or a loan now fails with 409 instead of orphaning those records. Rows that only point at it optionally are released: inventories are detached, customer and supplier links removed. The legacy organization delete also soft-deletes the organization's customers; the organization port must keep that step.
- **Refresh tokens are not migrated.** Their storage format changes (see `users`), so migrated users sign in again once their access token expires. Access tokens are unaffected.
- **Pending password-reset codes are not migrated.** A user who was mid-reset requests a new code.

## Legacy gaps recorded, not fixed

- `sale_orders_in_trip` cannot be traced to its trip: the legacy service increments `trip.sales` but never stores the trip id on the order. Adding a nullable `trip_id` later is an additive migration; existing rows cannot be backfilled.
- `trips.status` is free text (`inprogress`, `completed` are the values written).

## Tenancy

There is no tenant column. The legacy ERP is a single company: organizations are business partners (each owned by a user through `user_id` and linked through `user_organizations`), not tenants, and no query in the legacy code scopes data by tenant. The `companies` / tenant structure in the `init-str.yml` reference came from another project (decision D12). Per-resource ownership rules (e.g., only the owner or an admin may delete an organization) are enforced in the services, as in legacy.

## Data migration (MongoDB → PostgreSQL)

`src/database/data-migration/` copies `mongoexport` dumps into an empty, migrated database in one transaction. MongoDB itself is never contacted or modified: the script reads files only.

1. Export every collection (Extended JSON, one document per line):

   ```sh
   for c in users organizations departments employees attendances representatives customers categories products \
            inventories mobilestocks stocks stocktransfers suppliers purchaseorders purchaseinvoices invoicepayments \
            saleorders saleinvoices saleorderintrips accounts journals journalentries loans loaninstallments payrolls \
            trips tripinvoices stats; do
     mongoexport --uri "$MONGO_URI" --collection "$c" --out "dump/$c.json"
   done
   ```

2. Create the schema on the target: `npm run build && npm run migration:run`.
3. Dry run (the default; everything is rolled back): `npm run data:migrate -- --input dump`.
4. Review the report:
   - per table: documents, mapped rows, inserted, skipped, row count read back, sampled rows, sampled mismatches;
   - every issue, by id: skipped rows (missing required reference, required value missing, enum value unknown, broken check) and cleared optional references.
5. Commit: `npm run data:migrate -- --input dump --commit` (add `--allow-skips` once the skipped rows have been reviewed and accepted).

The run refuses a database that already holds data. It also fails, and rolls back, when:

- any table's count read back differs from the rows inserted;
- a sampled row (25 per table by default, `--sample`) differs from its source;
- rows were skipped without `--allow-skips`.

Reference handling: tables load parents first. A missing required parent skips the row; a missing optional one is cleared. Cycles and self-references (department manager, employee manager, parent account) are set after all rows are in.

The target is read from the same variables as the app (`DATABASE_URL` or `DB_*`), and the script prints it before starting. Check it before passing `--commit`.

**Rollback.** Before cutover, MongoDB remains the source of truth and the legacy app is unchanged, so rollback is to stop the NestJS app. To clear a committed PostgreSQL load, either recreate the target database and rerun steps 2–5, or `npm run migration:revert` and `migration:run`. Revert drops every table, so do this only before the NestJS app has accepted writes.

Tested by `test/data-migration.e2e-spec.ts` (fixture dump with dangling references, cycles, self-references, out-of-enum values and sequence gaps) and `src/database/data-migration/ejson.spec.ts`.
