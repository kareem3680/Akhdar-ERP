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
