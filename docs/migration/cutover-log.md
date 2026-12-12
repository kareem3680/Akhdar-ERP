# Cutover log

One entry per module moved from `src/legacy` to NestJS. A module is cut over when its routes are served by the NestJS app, it is listed in `test/contract/cutover.json`, and the contract test for its legacy routes passes. Decisions shared by all modules are in `equivalence.md`.

## identity

Routes: `/api/v1/auth`, `/api/v1/updatePassword`, `/api/v1/forgetPassword`, `/api/v1/adminDashboard`, `/api/v1/userDashboard` (`src/modules/identity`).

Kept from legacy:

- Paths, methods, status codes, response bodies and messages (validation messages copied from the legacy validators).
- JWT secret and access-token payload; legacy bcrypt password hashes still verify and are rehashed with scrypt on sign-in.
- `sendResetCode` answers 404 for an unknown email (it reveals which emails exist, as before).
- Access tokens stay valid until they expire after logout or a role change; logout clears only the refresh token.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Sign-up accepted any body field, including `role` | Only the documented fields are read; role is `user` |
| Sign-in reported a deactivated account before checking the password | Password first, then 403 for a deactivated account; constant-time when the email is unknown |
| A refresh token worked as an access token | Refused (D16) |
| Refresh tokens stored as bcrypt (72-byte check) | SHA-256, constant-time compare |
| Reset codes from `Math.random` | `crypto.randomInt` |
| `verifyResetCode` had no attempt limit | Strict throttle; with `email`, the code is cleared after 5 wrong tries |
| `resetPassword` accepted a verified code after it expired | Code must still be unexpired |
| `resetPassword` did not set `changedPasswordAt` | Set, so older tokens are refused |
| Keyword search also matched password and token columns | Only name, email, phone and position |
| Activate/deactivate with an unknown id answered 500 | 404 |
| Unknown organization ids at sign-up or create were stored | 400 field error `Organization not found` |

Other differences:

- A user's `organizations` are listed in insertion order of the link rows (by id) rather than the Mongo array order.
- Existing users must sign in again to get a refresh token after cutover (D14).
- `verifyResetCode` accepts an optional `email` (Postman updated); without it the legacy lookup by code is kept.

Verification: `test/identity.e2e-spec.ts` (behaviour) and `test/contract/routes.e2e-spec.ts` (every identity route: guest 401, wrong role 403, allowed call reaches the handler).

## organization: organizations

Routes: `/api/v1/organizations` and `/api/v1/organizations/:id` (`src/modules/organization/organizations`). The customer routes nested under `/organizations/:organizationId/customers` belong to the customer module and move with it. The rest of the legacy organization module (employees, departments, attendance, representatives) follows feature by feature; `test/contract/cutover.json` lists cut-over features by path.

Kept from legacy:

- Paths, roles, status codes (delete answers 204 with no body), messages and the `sanitizeOrganization` shape. Created or updated organizations show `userId: { id }`; reads show the owner's id, name, email and role.
- Non-admin users (CEO included) only list, read, update and delete organizations they own. Any allowed role may create an organization for any existing user.
- Creating an organization adds it to the owner's organizations; deleting one soft-deletes its customers (status `inactive`).
- Lists still return `customers: []`; a single organization lists its customers that are not soft-deleted.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Update accepted any schema field, including `userId` (moving the organization to another owner) | Only the validated fields; the owner cannot be changed here |
| `employeeCount` was always 0 (the virtual was never populated) | Number of users linked to the organization |
| Deleting an organization left orders, invoices and loans pointing at it, and the owner's link (the `remove` hook never ran) | Refused with 409 while required references exist, and nothing is soft-deleted; user and customer links are removed |

Verification: `test/organizations.e2e-spec.ts` and the contract test (5 routes).

## organization: departments

Routes: `/api/v1/departments`, `/api/v1/departments/:departmentId` and `/api/v1/departments/stats/overview` (`src/modules/organization/departments`), CEO and admin only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204 with no body), messages and the `sanitizeDepartment` shape. List items carry `employeeCount`, `totalSalary`, `avgSalary`, `minSalary` and `maxSalary`; a single department adds its first 10 active employees and `stats`.
- Names are stored lowercase and unique regardless of case. On create the code is always generated (three letters of the name and three digits); a `code` sent on create is validated, then replaced, as before; on update it is stored.
- Delete is refused with 400 while the department has active employees (checked before the 404).

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Create and update stored any schema field sent, including `createdBy` | Only the documented fields; `createdBy` is the signed-in user on create |
| Statistics of a single department were always 0 (the aggregation compared an ObjectId with the string id) | Real figures |
| List and overview items gained `_id: null` from the aggregation | Not included |
| `manager` was not checked on create and not looked up on update | Must be an existing employee (`Manager employee not found`) |
| Name uniqueness built a regex from the client's text | Plain case-insensitive comparison |
| Deleting a department whose only employees were inactive left them pointing at nothing | Refused with 409 while any employee belongs to it |
| Department codes used `Math.random` | `crypto.randomInt` |
| `active`, `description` and `location` were not validated by the route (only the Mongoose schema checked the description length) | Validated with field errors |

Verification: `test/departments.e2e-spec.ts` and the contract test (6 routes).

## organization: representatives

Routes: `/api/v1/representatives`, `/api/v1/representatives/stats` and `/api/v1/representatives/:id` (`src/modules/organization/representatives`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204 with no body), messages and the `sanitizeRepresentative` shape. Lists show `user` and `supervisor` with the legacy selected fields (`_id`, name, email, phone, role, position; a single read adds jobId and hireDate); create and update show their ids.
- One profile per user (`🛑 User already has a representative profile`), checked by the service as before; there is still no unique index.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Update stored any schema field sent, including `user` (moving the profile to another user) and an unchecked `supervisor` | Only the validated fields; `supervisor` must be an existing user (`🛑 Supervisor not found`) |
| `active` on create was not validated | `Active must be a boolean value` |
| The statistics object carried `_id: null` from the aggregation | Not included |

Verification: `test/representatives.e2e-spec.ts` and the contract test (6 routes).

## organization: attendance

Routes: `/api/v1/attendances` (list), `/today`, `/month`, `/day/:day`, `/check-in/:attendanceId` and `/check-out/:attendanceId` (`src/modules/organization/attendance`). Reads need sign-in only; check-in and check-out are for admin and employee roles. `PATCH` and `DELETE /api/v1/attendances/:id` had no handler in legacy and still answer the legacy 404 (`registered: false` in the route table). Scheduled jobs: D20.

Kept from legacy:

- Messages, status codes and the `sanitizeAttendance` shape: listed records show their employee's id, name and department id; check-in and check-out show the employee id.
- Check-in only from 06:00; `late` after 11:59, `present` before. Check-out after at least 4 hours; hours beyond the shift (default 9:00–17:00) are overtime, missing hours a deduction, both priced at salary ÷ (22 × 8) into the month's payroll (opened if missing), whose total is salary + bonus + overtime − deduction.
- `month` in `/month` is 0-based and defaults to the current month; `presentDays` counts `present` and `checked-out`, not `late`. The list filters `from`/`to` on both `date` and `createdAt`.
- Any admin or employee may check any record in or out: users and employees are not linked, so there is no ownership to check (decision below).

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| `/today` and `/day/:day` returned at most 10 records (default page size, no pagination info) | Every record of that day |
| Check-out updated the payroll, then saved the record, separately; concurrent check-outs (or the 20:00 job) could accrue the same day twice | One transaction, and a record is closed at most once |
| The daily job could create duplicates when two instances ran it | `ON CONFLICT DO NOTHING` on (employee, date) |
| An invalid `employee`, `from`, `to`, `month` or `year` query value caused a server error | 400 field error |
| `/month` echoed `year` as a string when it came from the query | A number |

Decision (ownership of check-in and check-out): kept as legacy, any admin or employee may check any record in or out. Restricting an `employee` to their own record needs a link from the signed-in user to an employee, and there is none: `users` and `employees` are separate collections with no reference between them, and matching them by email would be a guess (employee emails are not required to match an account) that could lock real employees out of attendance. Enforcing it means adding a user reference to employees and backfilling it, which is a schema and data decision for the business, so it is left as a follow-up rather than invented here. The routes stay limited to the admin and employee roles, as before.

Verification: `test/attendance.e2e-spec.ts` (with fixed clocks for the time rules), and the contract test (6 routes).

## organization: employees

Routes: `/api/v1/employees` (list, create), `/api/v1/employees/:employeeId` (read, update, delete), `/api/v1/employees/activate/:employeeId`, `/api/v1/employees/documents/:employeeId` (upload) and `/api/v1/employees/documents/:employeeId/:fileId` (delete) (`src/modules/organization/employees`), admin and CEO only. Avatars go to Cloudinary and documents to Google Drive as before (D21).

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages, the legacy field errors and the `sanitizeEmployee` shape. The list shows `department` (`_id`, name, code) and `manager` (`_id`, name, email, phone, employeeId); a single read adds the department description and the manager's job title, experience and age; writes show ids.
- Role rules: an admin assigns admin, employee, manager, CEO or accountant; a CEO assigns employee, manager or accountant; only admins delete or activate admin, CEO and HR employees.
- Update checks a new `role` but does not store it, as before.
- The bonus defaults to 5/10/15/20 % of the salary by level of experience. Creating an employee opens the month's payroll (`pending`, total = salary); deleting deactivates the employee and cancels unpaid payrolls; activating restores them to `pending`.
- Avatars: images up to 10 MB in the folder `ERP/users`; the old image is deleted after a replacement or a delete. Documents: up to two PDFs of 5 MB in `documents` (`documentsForDriver` is accepted and ignored, as before), shared as readable by anyone with the link.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| A birth date whose anniversary had not yet come this year failed create with `Assignment to constant variable.` | Age computed correctly |
| `HR` and `supervisor` passed the validator and then failed at the database | `🛑 Invalid role` (400) |
| Activate re-activated the employee before checking the actor may do so | Checked first |
| The avatar was uploaded before validation, leaving orphan images on refused requests | Uploaded after validation; removed again if the insert fails |
| `department` was not checked to exist | `Department not found` field error |
| A salary change left unpaid payrolls at the old salary | Unpaid payrolls take the new salary and total |
| Documents were appended by read-modify-write; concurrent uploads could lose one | Appended in one statement |
| Emails were normalized by `normalizeEmail` (dots removed from Gmail addresses) | Trimmed and lowercased only |
| Oversized files answered multer's message through the error middleware | Nest's 413 `File too large` |
| The creation payroll was dated the 30th of the month (in February, early March), while attendance, the monthly job and the unique (employee, date) key all name a month by its first day; the employee's first check-out therefore opened a second payroll for the same month, paying the salary twice (and in February the creation payroll fell into March) | Dated the first day of the month, so attendance accrues into it. Payrolls already dated the 30th in the legacy data are migrated as they are |

Verification: `test/employees.e2e-spec.ts` (Cloudinary and Drive replaced by in-memory fakes), `src/shared/files/files.spec.ts`, and the contract test (8 routes). The real Cloudinary and Drive calls were not exercised: no credentials in this environment.

## customer

Routes: `/api/v1/customers` and the same router under `/api/v1/organizations/:organizationId/customers` (`src/modules/customer`): list and read for any signed-in user; create, update, soft delete and the organization links for admin and employee; permanent delete for admin. Under an organization, only list and create use the parent organization (list filters on it, create links the customer to it alone); the other routes ignore it, and on `/:customerId/organizations/:organizationId` the inner organization wins, as Express merged params did.

Kept from legacy:

- Paths, roles, status codes (permanent delete answers 204), messages and the `sanitizeCustomer` shape, with `organizations` as `{ id, name }` items.
- A soft-deleted customer is invisible: list, read, update, soft delete, delete and the link routes answer as if it did not exist (the legacy `pre(/^find/)` hook), so `Customer has been deleted` (410) and `Customer already deleted` stay unreachable. Its email and phone can be reused.
- Email (`Email already in use` / `Email already in use by another customer`, field errors) and phone (`Phone number already exists`, 400) are unique among customers that are not soft-deleted, checked by the service; there is still no unique index.
- Update with `organizationId` replaces the customer's organizations.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| `organizations[].name` was always `Unknown Organization` (organizations have a `tradeName`, not a `name`) | The organization's trade name |
| Update stored any schema field sent, including `isDeleted` | Only the validated fields |
| Unknown organization ids were stored | `Organization not found`: a field error in the body, 404 on the link route |
| An invalid parent `:organizationId` caused a cast error | `Invalid Organization ID Format` field error |
| Permanent delete of a customer still used by orders or invoices left them dangling | 409 `STILL_REFERENCED` |

Order of `organizations`: by organization id, which is creation order for ObjectIds (the legacy array kept insertion order, which the relational link table does not record).

Shared fix found here: `keyword` search failed with a server error on entities whose text columns have camelCase names (`taxNumber`, and the employees' `jobTitle`, `nationalId`, `workLocation`), because the SQL used the property name. It now uses the column. Regression tests in the customers and employees suites.

Verification: `test/customers.e2e-spec.ts` and the contract test (16 routes, the whole legacy `customer` module).

## product

Routes: `/api/v1/categories` and `/api/v1/products`, with `/api/v1/products/:categoryId/products` (`src/modules/product`). Lists and the products of a category need sign-in; reading one category or product is public, as in legacy; writes are for admins.

Kept from legacy:

- Paths, roles, status codes (deletes answer 204), messages and the `sanitizeCategory` / `sanitizeProduct` shapes. Reads show the product's category populated (`_id`, `category`, `createdAt`, `updatedAt`; no `__v`); writes show its id.
- Category names are unique and compared exactly (case-sensitive): `🛑 Category already exists`. Product codes are unique: `Product code already exists`.
- `total` is unit × wholesale price, recomputed on every create and update (the legacy pre-save hook); a `total` sent by the client is ignored.
- Product images: up to 5 files in `img` (images up to 10 MB), stored in the Cloudinary folder `ERP/products` (D21). On create, `img` URLs in the body are kept when no file is uploaded; on update, only uploaded files replace the images, and the old ones are then deleted.
- The products of a category are all returned, unpaginated, oldest first; `Category not found` (404) for an unknown category.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Images were uploaded before validation, leaving orphan images on refused requests | Uploaded after validation; removed again if the insert or update fails |
| Update deleted the old images before saving; a failed save lost them | Old images deleted after a successful update |
| Update stored any schema field sent (`total`, timestamps, ...) | Only the validated fields |
| Deleting a category left its products pointing at nothing; deleting a product used by orders or stock left them dangling | 409 `STILL_REFERENCED` |
| A product whose images could not be deleted was still deleted, and images were deleted before the row | Row deleted first, images afterwards |

Shared fix found here: list filters on a reference by its legacy name (`?category=`, and the employees' `?department=` and `?manager=`) were ignored, because the column is `categoryId`. `findPage` now maps a many-to-one reference name to its column. Regression tests in the products and employees suites.

Verification: `test/products.e2e-spec.ts` and the contract test (11 routes, the whole legacy `product` module).

## inv: suppliers

Routes: `/api/v1/suppliers`, `/api/v1/suppliers/:supplierId`, `/soft-delete/:supplierId`, `/organizations/:organizationId` (list) and `/:supplierId/organizations/:organizationId` (`src/modules/inventory/suppliers`), admin and CEO only. The rest of the legacy `inv` module (inventories, stocks, transfers, mobile stocks) is still to come.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and the `sanitizeSupplier` shape, including `contactInfo` and `organizationsCount`. Lists and the single read show `organizationId` as `{ _id, tradeName }` items and `createdBy` as `{ _id, name, email }`; writes show ids. `createdBy` is the signed-in user.
- A soft-deleted supplier is invisible to every route. Its email and phone stay reserved: the unique indexes cover all suppliers, as the legacy sparse indexes did (`🛑 Email already exists`, `🛑 Phone number already exists`).
- `organizationId` on create may be one id or a list; on update it replaces the organizations. `contactPerson` on update replaces the whole contact.
- Soft delete does not change the status.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Update validated only `status`; other fields were checked by the schema on save, and any field could be set (`createdBy`, `isDeleted`, ...) | Every field validated with the schema's rules, as field errors; only those fields are stored |
| A duplicate of a soft-deleted supplier's email or phone reached the unique index and failed with a duplicate-key error | The legacy duplicate message (400) |
| Unknown organization ids were stored | `Organization not found`: a field error in the body, 404 on the link route |
| An invalid `:organizationId` on the organization list caused a cast error | `Invalid organization ID format` field error |
| Deleting a supplier used by purchase orders left them dangling | 409 `STILL_REFERENCED` |

Verification: `test/suppliers.e2e-spec.ts` and the contract test (8 routes).

## inv: inventories

Routes: `/api/v1/inventories` and `/api/v1/inventories/:inventoryId` (`src/modules/inventory/inventories`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages (`🛑 No document for this ID: …` on read and delete, `🛑 No inventory found with ID: …` on update) and the `sanitizeInventory` shape. The single read shows `organizationId` as `{ _id, tradeName }` and `managerId` as `{ _id, name, email }`; the list and writes show ids. `currentCapacity` equals `capacity`, as legacy computed it (the `usedCapacity` it subtracted never existed).
- Defaults: avatar and description `''`, capacity 1000, status `active`, `isActive` true.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| An uploaded `avatar` image passed the image filter and was then dropped (memory storage has no `file.path`), leaving `avatar: ''` | Stored in Cloudinary, in the folder the legacy upload helper picked for `avatar` fields (`ERP/users`) |
| Update validated four fields; the rest went through `Object.assign` and the schema | Every field validated (schema messages), and only those stored |
| Unknown `organizationId` or `managerId` were stored | Field errors `Organization not found` / `Manager not found` |
| Deleting an inventory holding stock left the stock pointing at nothing | 409 `STILL_REFERENCED`; order and invoice items keep their rows with no inventory (`SET NULL`) |

Shared fix found here: list filters and sorts on explicit foreign key columns (`?organizationId=`, `?categoryId=`, `?employeeId=`, ...) were ignored, because the column belongs to a relation. Regression test in the products suite.

Verification: `test/inventories.e2e-spec.ts` and the contract test (5 routes).

## inv: stocks

Routes: `POST /api/v1/stocks/:inventoryId`, `GET /api/v1/stocks/stocks/:inventoryId`, `GET /api/v1/stocks/:inventoryId/stocks/:stockId`, `PATCH` and `DELETE /api/v1/stocks/:stockId` (`src/modules/inventory/stocks`), admin and CEO only. Stock-in from a purchase order and stock-out to a sale order come with the purchase and sales modules (they answer with those orders and post journal entries).

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and the `sanitizeStock` shape, with `availableQuantity` (quantity − minimum, at least 0) and the transactions. The single read shows `productId` (`_id`, name, code, wholesalePrice), `inventoryId` (`_id`, name, location) and `lastUpdatedBy` (`_id`, name, email) populated; the list and writes show ids. The single read validates `:inventoryId` but does not use it, as before.
- An inventory's `capacity` is what is left: adding stock takes the quantity from it, a quantity change takes the difference, deleting gives the quantity back; `🛑 Insufficient capacity. Available: N` when it would go negative.
- The status follows the quantity on every write (`out-of-stock` at 0, `low-stock` up to the minimum, `overstock` from the maximum); a `status` sent on update is validated and then replaced, as the legacy pre-save hook did.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Capacity was read, checked and saved without a lock; concurrent writes could overdraw it | Inventory and stock rows locked in one transaction with the stock write |
| Create stored any field sent (`mobileStockId`, `status`, `transactions`, ...) | Only product, quantity, minimum and maximum |
| An unknown product was stored | `Product not found` field error |
| Updating the quantity of, or deleting, a mobile-stock stock (no inventory) failed with a server error | Allowed; there is no inventory capacity to adjust |
| Two simultaneous creates of the same product in an inventory reached the unique index | `🛑 Stock already exists for this product in inventory` |

Verification: `test/stocks.e2e-spec.ts` (including concurrent additions) and the contract test (5 routes).

## inv: mobile stocks

Routes: `/api/v1/mobile-stocks` and `/api/v1/mobile-stocks/:id` (`src/modules/inventory/mobile-stocks`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and shapes. Writes answer the `sanitizeMobileStock` fields; list items add `inventorySummary`, `topProducts` (the three largest holdings) and `capacityUsage`; the single read answers the legacy detailed object (`inventory.items` sorted by product name with their five latest movements, `statistics`, `itemsByStatus`, `capacityInfo`). Only stock with units counts.
- Creating a mobile stock writes the legacy zero-amount draft entry in the `mobile-stock-transfer` journal (accounts `mobile-stock` and `inventory-stock`) when that journal and those accounts exist; otherwise, or if it fails, the mobile stock is still created (`JournalPoster`, shared with the later stock-in and stock-out).
- Update refuses a capacity below the units held; delete refuses a mobile stock holding stock or on a trip in progress.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Update assigned any field after validating only `capacity` and `name` | All five fields validated as on create (the capacity may be any number, as before) |
| The detail showed a minimum quantity of 0 as 10 and a maximum of 0 as 1000 (`||` defaults) | The stored values |
| Deleting left the mobile stock's empty stock rows pointing at nothing | They are deleted with it |
| A mobile stock referenced by finished trips could be deleted, leaving the trips pointing at nothing | 409 `STILL_REFERENCED` |
| The unused data-repair helpers (`checkAndRepairMobileStockData`, `fixMobileStockProductReferences`, never routed) reassigned stock to arbitrary products | Not ported |

Verification: `test/mobile-stocks.e2e-spec.ts` (including the journal entry) and the contract test (5 routes).

## inv: stock transfers

Routes: `POST /api/v1/stock-transfers`, `GET /api/v1/stock-transfers` and `GET /api/v1/stock-transfers/document/:transferId` (`src/modules/inventory/stock-transfers`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes, messages, validation messages and shapes. Create answers `{ transfer, verification }` with ids; the list and the document answer the populated locations, creator and products (the document adds the product prices). Transfers are recorded as `delivered`, referenced `TR-<time>-<count>`.
- The checks and their order: one destination (naming both is refused like naming none), not the source, the destination then the source must exist, then for each product a source stock with enough units and, for an inventory destination, enough remaining capacity for all the products so far.
- The stock moves: the source stock loses the units, the destination stock (created if missing, minimum 10, maximum 1000) gains them, both statuses follow their quantity, each gets a `transfer` movement referencing the transfer, and the source inventory's capacity rises while an inventory destination's falls. A mobile stock's capacity is not checked, as before.
- A shipping cost writes the draft entry in the `expenses` journal (accounts `shipping` and `cash/bank`) when they exist, without undoing the transfer if it cannot.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Each product's stock was saved as soon as it passed its checks, so a later refused product left the earlier ones moved | One transaction: a refused transfer moves nothing |
| Concurrent transfers, or the same product listed twice, could overdraw a stock (each line was checked against the stored quantity and the saves raced) | Locations and stocks are locked; lines are checked cumulatively |
| `products[].name` and `code` were whatever the client sent, usually empty; `status`, `reference` and `approvedBy` could also be set from the body | Name and code are copied from the product; the other fields are not accepted |
| The list filters `from`, `to`, `destinationType`, `startDate`, `endDate` and `reference` never worked (`from`/`to` were also read as dates and failed; the others were also matched as literal fields, which found nothing) | They filter as the service intended: source and destination inventory, destination kind, creation date range, reference fragment. An unreadable date answers 400 |
| A post-save "verification" and "auto-fix" pass repaired references the non-atomic saves could leave unset | Not needed: the movements are written with the transfer in one transaction |

Verification: `test/stock-transfers.e2e-spec.ts` (including the rollback, concurrency and journal cases) and the contract test (3 routes).

## purchase: purchase orders

Routes: `/api/v1/purchase-orders` (list, create), `/api/v1/purchase-orders/:id` (read, update, delete), `/status/draft`, `/status/approved`, `/status/delivered`, `/approve/:id`, `/ship/:id`, `/deliver/:id` and `/cancel/:id` (`src/modules/purchase/purchase-orders`). Reads need sign-in only; create, update and the status routes are for admin and employee roles; delete is for admins.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages, the legacy field errors (including `Supplier not found`, `Organization not found`, `Product not found` and `Inventory not found`) and the `sanitizePurchaseOrder` shape: after a write the supplier, organization, creator and products show ids only; reads add names and contacts, and the single read shows each line's inventory as an object.
- Lines take the product's name and a total of quantity × wholesale price less the discount; `totalAmount` sums them. No line may exceed its inventory's remaining capacity. Orders are numbered `PO-<yyyymm>-<n>`, n counting the month's orders.
- Status transitions: draft → approved or canceled; approved → shipped or canceled; shipped → delivered or canceled; nothing leaves delivered, canceled or invoiced. The status routes still require a `status` field in the body, which they ignore, as before.
- Only drafts can be updated or deleted; delete is a soft delete (`isActive` false).
- Non-admins act only on orders of an organization they belong to (403 with the legacy messages).

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| In December the invoice number counted orders up to `<year>-13-01`, an invalid date, and order creation failed | The month's range is computed correctly |
| Concurrent creations could get the same invoice number and fail on the unique index | Retried with the next number |
| A non-admin's list showed only the first of their organizations | All of their organizations, as the single read already allowed |
| A non-admin could create an order for an organization they do not belong to (and then not see it) | 403 `Unauthorized to create a purchase order for this organization` |
| Soft-deleted orders could still be read, updated and moved through statuses | 404, like an unknown order |
| Update stored any body field (`organizationId`, `createdBy`, `invoiceNumber`, `totalAmount`, `isActive`, ...) | Only the validated fields: `supplierId`, `products`, `expectedDeliveryDate`, `status`, `notes` |
| Update could set any status, skipping the transitions (a draft straight to `delivered`, with no stock received) | `status` follows the transitions (from a draft: approved or canceled) |
| Updated lines were checked field by field and could be stored incomplete | `products` replaces the lines and each line is validated as on create |
| Delivery always set the order to `delivered`, even when only part was received, so the rest could never be delivered (and the invoice billed the full order) | The order stays approved or shipped until every line is received, then becomes `delivered`; deliveries can be made in parts |
| Delivered units joined the stock without taking up the inventory's capacity, and the stock status was not updated | They take up the capacity (400 with the legacy capacity message if it no longer has room) and the stock status follows the quantity |
| A missing or malformed `deliveredQuantities` caused a server error; text values were concatenated to the quantities | 400 `Delivered quantities must be an array of numbers` |
| Each line's stock was updated separately; a failure part-way left a partial delivery | One transaction, with the order, inventories and stocks locked |
| The delivery's stock movement had its order reference dropped (an `orderId` field the schema did not have) | The movement references the order (`referenceType` `PurchaseOrder`) |
| The status checks and the status write were separate; concurrent requests could both pass | The write is conditional on the status that was checked |

Verification: `test/purchase-orders.e2e-spec.ts` and the contract test (12 routes).

## inv: stock in

Route: `POST /api/v1/stocks/purchase-orders/stock-in/:purchaseOrderId` (`src/modules/purchase/stock-in`, beside the purchase orders it depends on), admin and CEO only.

Kept from legacy:

- Path, roles, status 200, message, the `{ purchaseOrder, stocks }` shape (`sanitizePurchaseOrder` with ids, `sanitizeStock` for each stock received into) and the legacy messages: unknown order (404), already delivered (400), a line without `inventoryId`, `productId` or `deliveredQuantity` (400), unknown inventory (404), not enough capacity (400).
- Goods go into the inventory each line names (which may differ from the inventory the order planned); the stock is created if missing and the inventory's capacity falls by the units received. The order becomes `delivered` once nothing remains to receive.
- The purchase entry in the `purchases` journal (accounts `purchases-expense` and `supplier (AP)`), written only when they exist and never undoing the stock-in.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Stock-in ignored the order's lines: any product, in any quantity, as many times as asked; the lines' delivered and remaining quantities never moved, so the order could only become `delivered` through the delivery route | Each product must be on the order (400 `🛑 Product <id> is not on this purchase order`) and is counted against its lines' remaining quantities (400 `🛑 Received quantity for product <name> exceeds remaining quantity. ...`); the lines record what was received, as a delivery does |
| Every stock-in posted the order's full `totalAmount` to the purchases journal, however little was received and however often it was called | The entry is for the value received: units × the line's net unit price (its total ÷ its quantity) |
| Draft, canceled and invoiced orders could be stocked in | Only approved or shipped orders, like a delivery (400 `🛑 Cannot stock in a purchase order with status: <status>`) |
| Products were stocked one by one; a refused line left the earlier ones stocked | One transaction, with the order, inventories and stocks locked; capacity is checked across all lines |
| Missing or malformed `products`, or a malformed id, caused a server error; text quantities were concatenated to the stock | 400 field errors; quantities are read as numbers |
| The stock movement was not recorded and the stock status was not updated | A `purchase` movement referencing the order; the status follows the quantity |
| A CEO could stock in any organization's order | Non-admins only those of their organizations (403 `Unauthorized to deliver this purchase order`), as for deliveries |

Verification: `test/stock-in.e2e-spec.ts` (including the journal entry and the rollback) and the contract test (1 route).

## purchase: purchase invoices

Routes: `POST /api/v1/purchase-invoices/:purchaseOrderId`, `GET /api/v1/purchase-invoices`, and `GET`, `PATCH`, `DELETE /api/v1/purchase-invoices/:invoiceId` (`src/modules/purchase/purchase-invoices`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and validation messages. Responses are the raw invoice document, as before (D22): ids after create, update and in the list; the single read populates the order (`_id`, `status`), supplier (`_id`, name, email, phone), organization (`_id`, tradeName) and products (`_id`, name, code).
- Only a delivered order can be invoiced. The invoice takes the order's number, supplier and organization; each line takes the order's quantities and wholesale price, the product's current code and retail price, a 14 % tax, and the invoice is due in 30 days, `pending` and `unpaid`.
- A paid invoice cannot be deleted, nor its payment status changed to anything but paid.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Line totals were quantity × wholesale price + 14 %, ignoring the discount the order's lines carried, so the invoice billed more than the order's `totalAmount` | The line's net total from the order (after its discount) + 14 % |
| Invoicing the same order twice failed on the unique invoice number with a server error | 409 `🛑 An invoice already exists for this purchase order` |
| Update assigned any body field (`products`, `totalPayment`, `supplier`, `invoiceNumber`, ...) | Only the validated fields: `paymentStatus`, `status`, `dueDate`, `notes` |
| Deleting an invoice that had payments left them pointing at nothing | 409 `STILL_REFERENCED` |
| A CEO could create, read, update and delete the invoices of every organization | Non-admins only those of their organizations (403), as for purchase orders |

Shared change: `pickFields` (the legacy `fields=` selection) now also keeps `_id`, which MongoDB always selected, so lists of raw documents keep their id.

Verification: `test/purchase-invoices.e2e-spec.ts` and the contract test (5 routes).

## purchase: purchase invoice payments

Routes: `POST /api/v1/purchase-invoice-payments/pay/:invoiceId`, `GET /api/v1/purchase-invoice-payments/:invoiceId` and `GET /api/v1/purchase-invoice-payments/stats/:invoiceId` (`src/modules/purchase/purchase-invoice-payments`), admin and CEO only. With this, the purchase module is cut over.

Kept from legacy:

- Paths, roles, status codes, messages and validation messages (amounts of at least 1). The payment is answered as its raw document (D22); the list populates the supplier and the invoice (with its supplier's name); the statistics keep their fields.
- A payment is taken from the balance the invoice's latest payment left (its total before the first); more than that is refused. The invoice becomes `paid` once less than one unit remains (legacy `Math.floor`), `partial` otherwise. Method defaults to cash, notes to an empty string.
- Each payment writes the entry in the `invoice/payment` journal (debit `supplier (AP)`, credit `cash/bank`) when they exist, without undoing the payment if it cannot.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Concurrent payments read the same latest balance and could together pay more than the invoice | The invoice is locked while a payment is recorded |
| Paying the balance as shown could be refused: binary rounding left it a hair below the amount (an invoice of 102.6 less 50 leaves 52.599999999999994, so paying 52.6 "exceeded" it) | Differences below one millionth are tolerated and the balance floors at 0 |
| The payment and the invoice status were saved separately | One transaction |
| A CEO could pay and read the payments of every organization's invoices | Non-admins only those of their organizations (403), as for invoices |

Verification: `test/purchase-invoice-payments.e2e-spec.ts` (including the concurrency and rounding cases) and the contract test (3 routes).

## sales: sale orders

Routes: `/api/v1/sale-orders` CRUD, the `status/draft|approved|delivered` lists and the `approve|ship|deliver|cancel/:id` status routes (`src/modules/sales/sale-orders`). Reads need sign-in only; writes admin and employee; delete admin only.

Kept from legacy:

- Paths, roles, status codes, messages and validation messages. The response is the legacy `sanitizeSaleOrder` shape, populated as legacy populated it (the single read shows each line's inventory as `{_id, name, location}`).
- Numbering `SO-<yyyymm>-<n>`, the stock check at creation and on product updates (`Stock not found for product … in inventory …` 404, `Insufficient stock for product …. Available: …, Requested: …` 400), and the line arithmetic: the product's wholesale price (the request's is ignored, as before), name and code; the request's retail price, discount and tax (tax 0 when not given); `total = quantity × price − discount % + tax %`; `totalAmount` = lines + shipping cost.
- Transitions `draft|pending → approved|canceled`, `approved → shipped|canceled`, `shipped → delivered|canceled`; only drafts are updated or soft deleted.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Shipping removed the stock without checking it was there (stocks went negative) and outside any transaction | Shipping checks every line's stock and removes it all or nothing, with the order, inventories and stocks locked |
| Canceling added the order's quantities back whatever happened before: canceling a draft or approved order created stock, and canceling a delivered (stocked-out) order was impossible while canceling a shipped one returned it only if shipping had removed it | One rule: an order's stock leaves once and comes back only if it left. Whether it is out is read from the stock movements that reference the order (`referenceType` `SaleOrder`), so no schema change |
| Shipping and canceling left inventory capacity untouched (only stock-out freed it) | Stock leaving frees capacity, stock coming back takes it (refused when the inventory has no room) |
| A line without an inventory matched any stock of the product (whichever MongoDB returned first) for the check and the stock movement | The line is sold from the inventory holding the most of the product, and that inventory is stored on the line |
| The stock check counted each line on its own, so two lines of the same product could together exceed the stock | Lines on the same stock are added up |
| Changing the shipping cost on update left `totalAmount` stale | `totalAmount` is recomputed from the stored lines and shipping cost |
| Update assigned any body field (`invoiceNumber`, `totalAmount`, `createdBy`, ...) and set any status, skipping the transitions | Only the validated fields; `status` follows the transitions; each line is complete as on create (it replaces the order's lines) |
| Any signed-in user could create orders for any organization; non-admin lists showed only their first organization | Non-admins create for, and list, read and change, their organizations' orders only (403), as for purchase orders |
| Status changes on soft-deleted orders were accepted | Soft-deleted orders are 404 |
| An order created in December was numbered against a month-13 date (the count query failed) | The month range is computed properly (shared `monthlyNumber` helper, now used by purchase orders too) |

Verification: `test/sale-orders.e2e-spec.ts` and the contract test (12 routes).

## inv: stock out against sale orders

Route: `POST /api/v1/stocks/sale-orders/stock-out/:saleOrderId` (`src/modules/sales/stock-out`, served by the sales module because it moves a sale order), admin and CEO only. With this every `inv` route is served by NestJS and the module is cut over.

Kept from legacy:

- Path, roles, status 200, the response (the sale order) and the messages: `🛑 No sale order found with ID: …` (404), `🛑 Sale order has already been delivered`, `🛑 Stock not found for product: …` (404), `🛑 Insufficient stock for product: …`.
- Any order not yet delivered can be stocked out (draft, pending, approved, shipped or invoiced) and becomes `delivered`; inventory capacity is freed by what leaves.
- The `sales` journal entry for the order's total (credit `sales-revenue`, debit `cash/bank`) when the journal and accounts exist, without undoing the stock-out if it cannot be written.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| An order shipped before its stock-out lost its stock twice (once on shipping, once here) | The stock leaves once: what shipping took is not taken again |
| A canceled order could be stocked out, removing stock and marking it delivered | 400 `🛑 Cannot stock out a sale order with status: canceled` |
| A line without an inventory matched any stock of the product, and its inventory lookup then crashed (500) | The line's inventory as stored by the order (the fullest one for legacy lines without one) |
| Stocks, inventories and the order were saved one by one with no transaction or lock: a failure part-way or two concurrent stock-outs left stock removed for an order still open, or removed twice | One transaction with the order, inventories and stocks locked |
| A CEO could stock out every organization's orders | Non-admins only those of their organizations (403 `Unauthorized to deliver this sale order`), as for stock-in |

Verification: `test/stock-out.e2e-spec.ts` and the contract test (1 route; the manifest now lists `inv` as a whole module).

## sales: sale invoices and their payments

Routes: `/api/v1/sale-invoices` (`GET /`, `POST /:saleOrderId`, `GET|PATCH|DELETE /:id`) and `POST /api/v1/sale-invoices/payments/:id` (`src/modules/sales/sale-invoices`). Reads need sign-in only; writes admin and employee; delete admin only.

Kept from legacy:

- Paths, roles, status codes, messages and validation messages, including the parameter errors `Sale order not found` and `Invoice already exists for this sale order` (400, `location: params`). The response is the legacy `sanitizeSaleInvoice` shape with its virtual `status` (`completed`, `in-progress`, `pending`).
- The invoice takes the order's number, its lines (code, quantity, prices, discount, tax, inventory), the request's notes (empty by default) and due date; the order becomes `invoiced`. Deleting is a soft delete that puts the order back to `pending`, refused for a paid invoice (`Cannot delete paid invoice`).
- Payments: `Payment amount must be positive`, `Payment amount exceeds amount due`; the invoice becomes `partial`, then `paid`. Payments post no journal entry.
- `paymentHistory` is always empty: legacy pushed payments into a field its schema did not declare, so Mongoose dropped them and none was ever stored.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Line totals were `quantity × price − discount`, leaving out the tax the line carried, and the shipping cost was not billed: the invoice billed less than the order's `totalAmount` (and the revenue its stock-out posted) | Each line's total from the order (discount and tax) and `totalPayment` = lines + shipping cost, i.e. the order's total |
| A payment updated `amountPaid` but not `amountDue` (the update skipped the model hook), so later payments were checked against the original total and could overpay | `amountDue` follows every payment and every `amountPaid` update; paying more than is due is refused |
| A payment amount sent as a string was concatenated (`0 + "50"` = `"050"`); a missing amount stored `NaN` | The amount must be a positive number (strings of digits accepted) |
| Concurrent payments, or invoicing the same order twice at once, raced | The invoice (payments) or the order (invoicing) is locked |
| Updating `amountPaid` left `amountDue` and the payment status stale | They are recomputed (`unpaid` at 0, `paid` when nothing is due, `partial` otherwise); more than the total is refused as before |
| Update assigned any body field (`totalPayment`, `products`, `invoiceNumber`, ...) | Only the validated fields |
| A deleted invoice still counted as the order's invoice, so the reopened order could never be invoiced again (and its number was taken) | Only active invoices count; a new invoice for the order is numbered `INV-<year>-<n>` (the legacy fallback) when the order's number is taken |
| A canceled order could be invoiced | 400 `Cannot invoice a sale order with status: canceled` |
| Soft-deleted invoices could still be read, updated and paid | 404 |
| Any employee could invoice any organization's order; non-admin lists showed only their first organization | Non-admins only their organizations' (403), as for sale orders |
| Invoice, order status and payment were separate writes | One transaction each |

Verification: `test/sale-invoices.e2e-spec.ts` and the contract test (6 routes).

## sales: sale orders in trip

Routes: `GET /api/v1/sale-orders-in-trip`, `POST /api/v1/sale-orders-in-trip/:tripId` and `GET /api/v1/sale-orders-in-trip/sale/:id` (`src/modules/sales/sale-orders-in-trip`), admin and CEO only. With this the sales module is cut over (`test/contract/cutover.json` lists `sales` as a whole module).

Kept from legacy:

- Paths, roles, status codes, messages and validation messages: `🛑 No completed trip found` (404) unless the trip is `completed`, `🛑 Product data is incomplete` for a good with no units or price, `🛑 No document for this ID: …` (404).
- Each good's total is `wholesalePrice × unit − discount %`; the code defaults to `PROD-<timestamp>`, the order date to now; the order number is random below 99999 (legacy drew it so and no consumer relies on its uniqueness); the order's total is added to the trip's `sales`. The record stores no trip, as the legacy collection did not.
- The response is the legacy shape: ids after a write, the populated customer and products (raw documents, D22) on reads.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Unknown customers or products were stored as dangling references | 400 field errors `Customer not found`, `Product not found` |
| The trip's sales total and the order were saved separately, and two concurrent orders could each add to the same stale total | One transaction with the trip locked |

Verification: `test/sale-orders-in-trip.e2e-spec.ts` and the contract test (3 routes).

## accounting: accounts

Routes: `POST|GET /api/v1/accounts`, `DELETE /api/v1/accounts/:accountId`, `GET /api/v1/accounts/journal-entries/:accountId` and `GET /api/v1/accounts/balance/:accountId` (`src/modules/accounting/accounts`), admin and CEO only. The accounting module is now registered in `AppModule` directly.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and validation messages; the `sanitizeAccount` shape, with the parent populated as `{ _id, name, code }` in the list. Lists show active accounts only.
- `🛑 Account code already exists` (400), `🛑 No account found with ID: …` (404), and `🛑 Cannot delete account with existing journal entries` (400, the legacy answer to deleting an account in use; the foreign key backs it with 409 `STILL_REFERENCED` should a line be written between the check and the delete).
- The account's journal lines with `totalDebit`, `totalCredit` and `balance = debit − credit`; the balance route adds `lastUpdated`.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Create stored any body field, including `isActive` | The validated fields plus the model's free-text `subtype` and `description`; `isActive` starts true |
| An unknown `parentAccount` was stored as a dangling reference | 400 field error `Parent account not found` |
| Two concurrent creates with the same code: the second failed on the unique index with a server error | 400 `🛑 Account code already exists` |

Verification: `test/accounts.e2e-spec.ts` and the contract test (5 routes).

## accounting: journals

Routes: `POST|GET /api/v1/journals`, `DELETE /api/v1/journals/:journalId` and `GET /api/v1/journals/entries/:journalId` (`src/modules/accounting/journals`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages, validation messages and the `sanitizeJournal` shape. The journal's entries come in the `sanitizeJournalEntry` shape (with `totalDebit` and `totalCredit`, each line's account as `{ _id, name, code }`), first page only, as legacy listed them.
- `🛑 Journal code already exists` (400), `🛑 No journal found with ID: …` (404), `🛑 Cannot delete journal with existing entries` (400; the foreign key backs it with 409).

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Create stored any body field (`createdAt`, ...) | `name`, `journalType` and `code` only |
| Two concurrent creates with the same code: the second failed on the unique index with a server error | 400 `🛑 Journal code already exists` |

Verification: `test/journals.e2e-spec.ts` and the contract test (4 routes).

## accounting: journal entries

Routes: `POST|GET /api/v1/journal-entries`, `GET|PATCH|DELETE /api/v1/journal-entries/:journalEntryId` and `POST /api/v1/journal-entries/post/:journalEntryId` (`src/modules/accounting/journal-entries`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages, validation messages and the `sanitizeJournalEntry` shape; lists and the single read populate the journal (`{ _id, name, journalType }`) and each line's account (`{ _id, name, code }`, plus `type` on the single read).
- `🛑 No journal found with ID: …` and `🛑 No account found with ID: …` (404) on create; `🛑 No document for this ID: …` on the single read; `🛑 No journal entry found with ID: …` (404); `🛑 Cannot update posted journal entry`, `🛑 Cannot delete posted journal entry`, `🛑 Journal entry already posted` (400).
- The reference defaults to `JE-<timestamp>-<count + 1>`; entries start as drafts; deleting removes the entry and its lines.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| An unbalanced entry failed in the model hook with a server error | 400 `Total debits must equal total credits` (differences below one millionth tolerated) |
| Create and update assigned any body field: an entry could be created or updated as `posted` without moving any balance, and lines were not re-validated on update | Create takes the validated fields (and `date`); update takes `journalId`, `lines` (validated and balanced as on create), `reference`, `notes`, `date` and `status` `draft`/`void` only; posting goes through its route |
| Posting a line with both a debit and a credit applied the debit only | Each line moves its account by `debit − credit` |
| Posting saved the status and each balance separately: two concurrent posts could both apply the balances, and a failure part-way left balances half moved | One transaction with the entry and its accounts locked |

Verification: `test/journal-entries.e2e-spec.ts` and the contract test (6 routes).

## accounting: payrolls

Routes: `GET /api/v1/payrolls`, `PATCH /api/v1/payrolls/:payrollId`, `POST /api/v1/payrolls/pay/:payrollId` and `GET /api/v1/payrolls/employee/:employeeId` (`src/modules/accounting/payrolls`), admin and CEO only. Payrolls are still opened and accrued by attendance through `PayrollLedger` (ported earlier).

Kept from legacy:

- Paths, roles, status codes, messages and the `sanitizePayroll` shape; lists populate the employee and creator (`{ _id, name, email }`). The employee history answers `employeeId`, `payrolls`, `summary` and `paginationResult` (first page).
- Update writes bonus, deduction, overtime, salary, status, payment method and payment date, refuses paid payrolls (`🛑 Cannot update paid payroll`), and recomputes `total = salary + bonus + overtime − deduction`, month and year, as the save hook did.
- Paying needs the `cash/bank` and `HR Salaries` accounts (`🛑 Required accounting accounts not found`, 404) and a payroll journal (`🛑 Payroll journal not found`, 404); it writes a posted entry (`PAY-<timestamp>`, credit `cash/bank`, debit `HR Salaries`, the legacy descriptions), moves both balances, and marks the payroll paid with today's date and the method given (default `bank_transfer`). `🛑 Payroll has already been paid` (400).

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Paying answered 500 every time (the response used `sanitizeJournalEntry`, which the service never imported) after having written the entry, the balances and the paid status | 200 with `{ payroll, journalEntry }` |
| Paying looked only for a journal of type `payroll/payment`, which the journal validator does not allow creating, so payment was impossible without a database edit | `payroll/payment` first, else the creatable `payroll` type |
| The entry, the balances and the payroll were saved one by one: concurrent payments could pay twice, a failure part-way left money moved for an unpaid payroll | One transaction with the payroll and both accounts locked |
| Update was unvalidated: any status (including `paid`, skipping the payment and its entry), negative amounts, and a negative total failed in the model with a server error | Validated as the model and create validator did; status `draft`, `pending` or `cancelled` only (paying goes through its route); a negative total is 400 `Total cannot be negative` |
| A cancelled payroll could be paid | 400 `🛑 Cannot pay a cancelled payroll` |

Verification: `test/payrolls.e2e-spec.ts` and the contract test (4 routes).

## accounting: loans

Routes: `POST|GET /api/v1/loans`, `GET|PATCH|DELETE /api/v1/loans/:loanId`, `POST /api/v1/loans/approve/:loanId` and `GET /api/v1/loans/summary/:loanId` (`src/modules/accounting/loans`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and validation messages. Terms as the save hook computed them: `totalPayable = loanAmount + interest %`, `installmentAmount = totalPayable / installments`, the balance starting at the total.
- Approval (pending loans only, `🛑 Only pending loans can be approved`) creates one installment a month from the start date, writes the posted `loan` journal entry (`LOAN-<id>`, debit `Loan Payable`, credit `cash/bank`) and adds the total to both balances when that journal and those accounts exist, and activates the loan; it answers `{ loan, installments, journalEntryCreated }` (installments as raw documents, D22).
- `🛑 No loan found with ID: …` (404), `🛑 No document for this ID: …` on the single read, `🛑 Cannot delete loan with existing installments` (400); the summary's counts and totals; `borrower` and `status` list filters.

Judgement call (kept, not fixed): the approval entry debits `Loan Payable` and credits `cash/bank` yet adds the total to both balances, and an installment payment does the mirror image. The lines and the balance moves disagree with the posting rule of `POST /journal-entries/post` (debit − credit), but which side is wrong depends on whether these loans are money the company borrows or lends, which the code does not settle (the description says "Cash received from bank", the borrower is a user or organization). Both are kept as legacy wrote them; worth a business decision.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Every route answering a loan failed with a server error: `sanitizeLoan` calls `formatDate`, which is defined nowhere, so create, list, read, update, approve and summary answered 500 after their writes | They answer the `sanitizeLoan` shape the code describes (dates as ISO strings) with its `summary`; the single read adds the loan's `installments` |
| A borrower that does not exist was stored as a dangling reference | 400 field error `Borrower not found` |
| Update assigned any field: a pending loan could be set `active`, `completed`, ... without installments or its entry; a non-pending loan's terms could be changed (its total moved, its installments and balance did not); a changed term left the balance stale | Pending loans only (`🛑 Can only update pending loans`); terms (validated as on create) recompute the total, installment amount and balance; status `pending` or `rejected` only, approval through its route |
| Approval wrote the installments, entry, balances and status one by one: two concurrent approvals doubled the installments, a failure part-way left a half-approved loan | One transaction with the loan and accounts locked |

Verification: `test/loans.e2e-spec.ts` and the contract test (7 routes).

## accounting: loan installments and the loan jobs

Routes: `GET /api/v1/loan-installments`, `GET /api/v1/loan-installments/overdue`, `GET|DELETE /api/v1/loan-installments/:installmentId` and `POST /api/v1/loan-installments/pay/:installmentId` (`src/modules/accounting/loan-installments`), admin and CEO only. Jobs: `LoanScheduler` (`src/modules/accounting/loans/loan.scheduler.ts`) on `@nestjs/schedule`, with the legacy `node-cron` timings.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and validation messages, and the `sanitizeLoanInstallment` shape: a pending installment past due reads `overdue` with `daysOverdue`, otherwise `daysUntilDue` (both rounded up, as legacy did).
- Filters `loanId`, `status`, and `from`/`to` on the due date; the overdue list (pending or overdue, due before now) with `totalOverdue` for the page.
- Paying marks the installment paid (date given or now, method, notes), reduces the loan's balance (floored at 0) and completes the loan when nothing remains, and writes the posted `loan/payment` entry (`INST-<id>`, debit `cash/bank`, credit `Loan Payable`) subtracting the amount from both balances when that journal and those accounts exist; it answers `{ installment, loan, journalEntryCreated }`. `🛑 Installment has already been paid`, `🛑 Cannot delete paid installment` (400), `🛑 No installment found with ID: …` (404).
- Jobs: daily at 00:00 pending installments past due become overdue; on the 1st at 00:00 active loans with an installment overdue for more than 30 days become defaulted; daily at 09:00 installments due within three days are counted and logged (legacy only logged them; no notification channel exists). Each job is a conditional bulk update or a read, so running on several instances is safe.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Every route answering an installment failed with a server error (the sanitizer calls the undefined `formatDate`), paying included, after its writes | They answer the documented shape |
| Paying wrote the installment, the loan, the entry and the balances one by one: concurrent payments of the same installment could both reduce the loan, a failure part-way left them disagreeing | One transaction with the installment, loan and accounts locked |
| A cancelled installment could be paid | 400 `🛑 Cannot pay a cancelled installment` |
| A paid installment could be deleted between the check and the delete | The delete is conditional on the installment not being paid |
| The `from`/`to` filters also bounded the creation date (the shared list helper reads them) | They bound the due date only |

The accounting direction of the payment entry is kept as legacy wrote it; see the judgement call under accounting: loans.

Verification: `test/loan-installments.e2e-spec.ts` (including the jobs) and the contract test (5 routes).

## accounting: trips

Routes: `POST|GET /api/v1/trips`, `GET|PATCH|DELETE /api/v1/trips/:id` and `PATCH /api/v1/trips/complete/:id` (`src/modules/accounting/trips`), admin and CEO only.

Kept from legacy:

- Paths, roles, status codes (delete answers 204), messages and validation messages. `🛑 No document for this ID: …` (404) on read and update, `🛑 No trip found with ID: …` (404) on delete and complete, `🛑 Trip is already completed` (400).
- The `sanitizeTrip` fields. Writes answer the representative, car and product ids. Reads answer them populated as legacy selected them; only the fields that exist are kept, so the representative is `{ _id, region }` (it has no name, phone or email).
- Each product's total is quantity × price, and the trip's `totalProductsValue` is their sum. `loadedAt` is set when a trip is created with products. The trip number is random below 99999, as with the sale orders in trip.
- The list adds the car's `inventorySummary`, `inventory` and `capacityUsage`. The single read adds `inventory` (`transferredProducts`, `itemsByStatus`, `categoryStats`, `statistics`) and `capacityInfo`. Both are built from what the car holds (units > 0), sorted by product name. `totalCostValue` stays 0 (products have no cost price), and the legacy-only `productsStats` never reached a response (the sanitizer dropped it).
- Completing sets `completedAt` and, when given, `expenseses`, and turns pending and loaded products into sold.

Fixed (behaviour changes) and judgement calls:

| Legacy | Now |
| --- | --- |
| A product line without a price passed the route and then failed the schema with a server error | Field error `Price is required` |
| Updating a line to 0 units passed the route (`isInt({ min: 0 })`) and then failed the schema (`min: 1`) with a server error | Field error `Quantity must be at least 1` |
| Update assigned any field sent (`tripNumber`, `totalProductsValue`, `completedAt`, ...) | Only the validated fields. `representative`, `car` and `date` are accepted and validated as on create; `returnedQuantity` and `notes` on product lines are validated |
| Unknown representative, car or product ids were stored | Field errors `Representative not found`, `Mobile stock not found`, `Product not found` |
| Driver and location could be any non-empty value | They must be strings (they are stored as text) |
| Delete looked for sale orders in trip by a `trip` field their schema does not have; Mongoose 8 does not filter on undeclared fields, so the check never matched and deletes always went ahead | Kept as the effective behaviour: nothing links a sale order in trip to its trip, so there is nothing to guard. The trip's products are deleted with it |
| `transferHistory` matched movements whose `referenceType` is `transfer`, but transfers are recorded as type `transfer` with reference type `StockTransfer`, so it was always empty | The car's five latest movements of type `transfer` |
| The single read assigned the inventory to a populated Mongoose path; whether it survived the cast is unclear | It is answered, as the code computed it to be |
| Update, complete and their product changes were separate writes | One transaction each, with the trip locked; completing twice at once completes it once |

Verification: `test/trips.e2e-spec.ts` and the contract test (6 routes).

## accounting: trip invoices

Routes: `GET /api/v1/trip-invoices` and `POST /api/v1/trip-invoices/:saleOrderId` (`src/modules/accounting/trip-invoices`), admin and CEO only. With this the accounting module is cut over: `test/contract/cutover.json` lists `accounting` as a whole module.

Kept from legacy:

- Paths, roles, status codes, messages and validation messages: `🛑 Sale order not found` (404), `🛑 Invoice already exists for this sale order` (400), `Invalid sale order ID format`.
- The `sanitizeTripInvoice` shape `{ id, saleOrderId }`. The legacy collection kept no timestamps, so there are none. After a write `saleOrderId` is the id. In the list it is the sale order with the fields legacy selected, `{ _id, orderNumber, total, orderDate }`; legacy's nested customer and product populates applied to fields that selection left out, so they never showed.
- Invoicing writes the draft entry in the `sales` journal when that journal and the `sales-revenue` and `cash/bank` accounts exist: credit revenue and debit cash/bank by the order's total, with the legacy descriptions. If anything is missing, or the write fails, the invoice still stands (`JournalPoster`).
- The unrouted `getTripInvoiceService` is not ported.

Fixed (behaviour changes):

| Legacy | Now |
| --- | --- |
| Two simultaneous requests could both pass the "already invoiced" check and invoice the same sale order twice | The sale order is locked while it is checked and invoiced: one invoice, the other request gets the 400 |

Verification: `test/trip-invoices.e2e-spec.ts` (including the concurrent double invoice and the entry) and the contract test, which now covers every accounting route.

## stats

Routes: `GET /api/v1/stats` and `GET /api/v1/stats/history` (`src/modules/stats`), admin and CEO only. The stats module is cut over whole.

Kept from legacy:

- Paths, roles, messages and the query validation (`from`, `to`, `type`) on both routes.
- Every figure is computed as before:
  - Revenue is the credits, and expenses the debits, of the four production accounts legacy named by id. Migrated rows keep their ids (D2), so those ids still identify them.
  - The bank figure is the bank account's amount (by id) plus the profit.
  - Receivables are the unpaid sale invoices' totals.
  - Payables are the remaining amount of each purchase invoice's latest payment, plus the payrolls not yet paid (see below).
  - Gross profit is the sale order items' totals minus the sum of the products' wholesale prices.
  - Monthly sales are the items of orders created in the last 30 days.
- Legacy's placeholder and growth figures are kept as the dashboard reads them: the percentage strings with their defaults (`+20.1`, `+12.5`, `+8.2`, `-3.4`), `conversionRate`, `avgOrderValue`, `activeSessions: 1429`, and the `recentActivities` times with their placeholders.
- Every `GET /stats` still stores a snapshot of the eight schema figures. The history answers the snapshots, newest first, filtered by `calculatedAt` only when both `from` and `to` are given. It answers the stored documents with `_id` and no `__v` (D22).

Fixed (behaviour changes) and judgement calls:

| Legacy | Now |
| --- | --- |
| Payables added payrolls with status `unpaid`, a status payrolls never have (draft, pending, paid, cancelled), so salaries owed never counted. In PostgreSQL that query would fail, as the status is an enum | Draft and pending payrolls count (paid and cancelled do not). This changes `totalPayable` wherever unpaid payrolls exist |
| Every figure loaded whole collections into memory and looped over them (one query per purchase invoice for its payments) | SQL sums and counts. The results are the same, except that a sale order item with no total no longer turns the sales figures into `null` (NaN); it counts as 0 |
| The accounts were looked up by hard-coded ids | Kept, in one named constant. A database whose accounts have other ids reads 0 for those figures, as legacy did |

Verification: `test/stats.e2e-spec.ts` (figures, snapshot, history filter, validation, roles) and the contract test (2 routes).

## Removing the legacy code

Every legacy route is served by the NestJS app: `test/contract/cutover.json` lists all nine legacy modules, and the contract test checks each of their routes against `test/contract/legacy-routes.json`, which stays as the record of the legacy contract. The legacy jobs run on `@nestjs/schedule` (attendance, payrolls, loans). The log-file cleanup was not ported, because the app writes no log files (`equivalence.md`).

`src/legacy/` is deleted, along with its exclusions from the TypeScript, oxlint and Vitest configurations. Nothing in the NestJS app imported it. The Express, Mongoose and node-cron dependencies had already left `package.json` when the NestJS project was scaffolded, so no dependency changes.
