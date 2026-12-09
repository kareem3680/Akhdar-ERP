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
