# Express → NestJS equivalence and decision record

Installed versions at the time of writing: Node.js 26.14 (active LTS line), `@nestjs/core` 12.6.3, TypeScript 6.0.3, `typeorm` 1.1.4 with `@nestjs/typeorm` 12.0.3, `pg` 8.23, PostgreSQL 19 (Docker `postgres:19-alpine`). References: https://docs.nestjs.com/ and the official NestJS agent skills installed in `.claude/skills` (recipes checked on the released packages).

## 1. Building blocks

| Legacy (Express) | NestJS | Where |
| --- | --- | --- |
| `protect` middleware (Bearer JWT, load user, `changedPasswordAt`, inactive → 403) | `@nestjs/authentication` global guard + `LegacyJwtProvider` (custom `AuthenticationProvider`, `@nestjs/jwt`) | `src/modules/identity/auth` |
| `allowedTo(...roles)` | `@nestjs/authorization` global guard + `RolesPolicy` via `@Roles(...)` (`@Can()`); auth-only routes use `@Can.Anyone()` | `src/modules/identity/auth` |
| public routes (no `protect`) | `@Public()` | controllers |
| `req.user` | `@CurrentUser()` in controllers, `AuthenticationContext` in services | |
| express-validator chains + `validatorMiddleware` | class-validator DTOs + global `LegacyValidationPipe` (`whitelist`, `transform`), answering the legacy `400 { errors: [{ type, value, msg, path, location }] }` | `src/common/pipes` |
| `check('id').isMongoId()` | `ObjectIdPipe(message)` on `@Param()` | `src/common/pipes` |
| `globalError` middleware, `ApiError` | global `HttpExceptionFilter` (`APP_FILTER`) and Nest HTTP exceptions; body `{ status: 'fail' \| 'error', message }` | `src/common/filters` |
| `next(new ApiError(msg, code))` | `throw new XxxException(msg)` | services |
| 404 catch-all `🛑 Can not find this route` | same text from the exception filter for unmatched routes | |
| `express-async-handler` | async handlers (Nest awaits them) | |
| `express.json({ limit: '350kb' })` | `bodyParser: false` + `app.useBodyParser('json', { limit: '350kb' })` | `src/app.setup.ts` |
| `helmet()`, `compression()` | same middleware through `app.use()` | `src/app.setup.ts` |
| `cors({ origin: '*' })` | `app.enableCors()`: `ALLOWED_ORIGINS` list when set, `*` otherwise (legacy default) | `src/app.setup.ts` |
| `app.set('trust proxy', 1)` | `TRUST_PROXY` (default `1`) | `src/app.setup.ts` |
| `express-rate-limit` 250 / 15 min / IP | `@nestjs/throttler`: `default` throttler with one budget per IP across routes (`THROTTLE_LIMIT`/`THROTTLE_TTL`, defaults 250 / 15 min); `strict` throttler (10 / 15 min / route / IP) on sign-in and reset-code routes via `@StrictThrottle()` | `src/shared/rate-limit` |
| `hpp()` | not needed: list filters read the last value of a repeated query key | `src/common/query/list-query.ts` |
| `mongo-sanitize` | not applicable: SQL through TypeORM parameters; filter and sort keys are checked against entity metadata | |
| DOMPurify on body/params/query | same DOMPurify pass on the JSON body (`sanitizeInputMiddleware`) | `src/common/middleware` |
| `morgan` + winston file logs per module | Nest `ConsoleLogger` (JSON in production, redacted keys) to stdout; NestJS Observe | `src/main.ts` |
| `ApiFeatures` + `servicesHandler` | `findPage()` (TypeORM query builder) + per-module repositories and mappers | `src/common/query` |
| `sanitizeXxx()` response shapers | per-module mapper functions (`compact()` drops NULLs as Mongo omitted unset fields) | modules |
| Mongoose models, hooks, virtuals | TypeORM entities, migrations; hooks move to services (see `schema.md`) | modules |
| `node-cron` jobs | `@nestjs/schedule` `@Cron()` | modules |
| `dotenv` `config.env` | `@nestjs/config` with a Zod schema validated at startup | `src/config` |
| `mongoose.connect` + SIGINT handler | `@nestjs/typeorm` `TypeOrmModule.forRootAsync` + `app.enableShutdownHooks()` | `src/shared/database` |
| callbacks / promise chains | typed `async`/`await` | |
| — | `/health` (liveness) and `/ready` (database ping) with `@nestjs/terminus` | `src/shared/health` |
| — | `X-Request-Id` echoed or assigned per request; adopted by NestJS Observe as the trace id | `src/common/middleware` |

## 2. Decisions

Each entry: feature, documentation consulted, approach, compatibility notes, deviation and reason.

### D1. Side-by-side cutover without a runtime proxy

- Requested: legacy keeps serving behind per-module feature flags until parity.
- Finding: every legacy runtime dependency (express, mongoose, …) was already removed from `package.json` before this work, and legacy and NestJS would write to different databases (MongoDB vs PostgreSQL). Routing some routes to each would split the data of one business across two databases mid-flight.
- Approach: legacy code stayed in `src/legacy/` as the porting reference (not compiled, not linted) until every module was cut over, and was then deleted; `inventory.md` names the commit it was read from. The "flag" per module is its registration in `AppModule` plus its entry in `test/contract/cutover.json`; the route contract test checks every route of every cut-over module. Production cutover is one switch after the data migration (`data-migration.md`).

### D2. Identifiers keep the ObjectId format

- Primary keys are `char(24)` strings in the ObjectId format, generated by `newObjectId()` (timestamp + process-unique bytes + counter).
- Why: ids are part of the API (paths, bodies, responses, client storage); migrated rows keep their ids, so foreign keys need no remapping and clients keep working; validators keep `isMongoId` semantics.

### D3. Configuration validation with Zod

- Docs: `/application/configuration`; `@nestjs/config` 12.1 accepts any Standard Schema as `validationSchema`. Zod 4 chosen (Standard Schema, no extra Joi dependency; Joi was not in the dependency set).

### D4. Validation with class-validator

- Requested by the migration brief. Docs: `/application/validation`. Global `LegacyValidationPipe` extends `ValidationPipe` (`whitelist: true` strips undeclared fields, which also closes the legacy mass-assignment paths; `transform: true`).
- `@ValidateIf((_, v) => v !== undefined)` is used instead of `@IsOptional()` where `null` must not pass (skill guidance).

### D5. Authentication keeps the legacy token format

- Docs: `/security/authentication`; skill `nestjs-auth` ("a secret or token format fixed by the task").
- Tokens stay HS256 JWTs with payload `{ userId }` signed with `JWT_SECRET`, so tokens issued by the legacy app stay valid after cutover. Signed and verified with `@nestjs/jwt`; verification plugs into `@nestjs/authentication` as a custom `AuthenticationProvider`, keeping the global guard, `@Public()` and `@CurrentUser()`.
- `@nestjs/authentication`'s `TokenService` was not adopted: it changes the claims (`sub`), the refresh response shape and adds rotation semantics the clients do not expect.

### D6. Password hashing

- New hashes use `PasswordHasher` (scrypt) from `@nestjs/authentication`. Migrated bcrypt hashes (`$2a$`/`$2b$`, cost 8) are verified with `bcryptjs` and replaced by a scrypt hash at the next successful sign-in. Unknown emails are checked against a dummy hash so timing does not reveal registered emails.

### D7. Error bodies

- One global exception filter answers the legacy shapes. Unexpected errors answer `500 { status: 'error', message: '🛑 Something went wrong, please try again later' }` and are logged once with the stack; the legacy app returned `err.message` (and in development the stack and error object) to clients.
- The 429 body is now JSON `{ status: 'fail', message }` with the legacy text; express-rate-limit sent the text alone.

### D8. Rate limits

- Legacy: one budget of 250 requests per 15 minutes per IP for all routes. Kept as the `default` throttler (key per IP only). Added a `strict` throttler (10 per 15 minutes per route and IP) for sign-in and reset-code routes: the legacy reset code (6 digits, 10 minutes) could be brute-forced within the global budget from many IPs.

### D9. Input sanitising kept

- The DOMPurify pass is kept on JSON bodies: stored text keeps the legacy form, and legacy password hashes were computed from sanitized input, so a password containing markup only verifies if the same pass runs before sign-in.

### D10. Linting

- The project's linter is oxlint (not ESLint). The brief's `@typescript-eslint/no-explicit-any: error` is applied as oxlint's `typescript/no-explicit-any: error`; adding ESLint would duplicate tooling.

### D11. List pagination cap

- `limit` is capped at 1000 (legacy: unbounded). Unknown filter keys are ignored (Mongoose 8 with `strictQuery: false` applied them and returned no rows).

### D12. Architecture reference (`init-str.yml`)

- Followed in intent: `src/common`, `src/config`, `src/shared/{database,health,rate-limit,...}`, `src/modules/<domain>/<feature>` with DTOs, repository and entities next to the feature.
- Deviations (NestJS docs and skills win): no `CommonModule`/`SharedModule` catch-alls (pure helpers live in plain files); no Passport strategies (`@nestjs/authentication`); no `cache` or `tenant` shared modules until a feature needs them (`src/shared/email` arrived with identity); no empty placeholder files; no `companies` module or `add-company-id` script — the reference comes from another project (`auth-nest`), and the legacy ERP has no company/tenant concept (see `schema.md`, "Tenancy").

### D13. Referential integrity on delete

- Every legacy reference is a foreign key (`schema.md`). Required references are `RESTRICT`: deleting a row that others still need (e.g., an organization with orders or invoices) is refused with 409 instead of leaving dangling ids as the legacy app did: `{ status: 'fail', message: '🛑 This record is still used by other records and cannot be removed' }` from the global filter (SQLSTATE 23001). Every FK declares its delete action, so 23503 only means a write names a missing row: 400 `🛑 A referenced record does not exist` (services check references first; this covers races). Optional references are `SET NULL`; embedded arrays and link tables cascade.

### D14. Data carried over by the data migration

- All business data, ids, timestamps, legacy password hashes and pending reset codes (already stored as SHA-256) are copied. Refresh tokens are not, because their stored hash changes (legacy bcrypt covered only the first 72 bytes of the token), so users sign in again once their access token expires.

### D15. Email through `@nestjs/mail`

- Legacy: `sendEmail` posted to the Brevo HTTP API (hosts that block SMTP) with `EMAIL_FROM`/`EMAIL_BRAND_NAME`. Now `MailModule` (`src/shared/email`) with one transport chosen by `MAIL_TRANSPORT`: `smtp` (`SMTP_URL`), `brevo` (a `MailTransport` for the same Brevo endpoint) or `log`. Default: production uses `brevo` when `BREVO_API_KEY` is set, otherwise `smtp`; `log` is refused in production; elsewhere `log`, so development never sends real mail. `MAIL_FROM`/`MAIL_BRAND_NAME` win over the legacy names.
- The branded HTML layout and subjects are kept. Transient provider failures are retried by the mailer. Welcome emails are sent after the user is committed and their failure is only logged; reset-code emails still fail the request (500, legacy text) and the stored code is cleared.

### D16. Refresh tokens

- Same JWT secret and `{ userId }` access payload (D5). Refresh tokens now carry `type: 'refresh'` and a `jti`, and are refused as access tokens (legacy accepted them, since both had the same format). The stored copy is a SHA-256 hash compared in constant time (legacy bcrypt checked only the first 72 bytes).

### D17. Error messages on 5xx

- Unexpected errors still answer the generic legacy text. Errors the code raises on purpose (`ApiError`, e.g. "🛑 Failed to send reset email") keep their message, as the legacy `ApiError` did.

### D18. Strict rate limit is configurable

- `THROTTLE_STRICT_LIMIT` (default 10, per 15 minutes per route and IP) sets the D8 strict budget; e2e tests raise it.

### D19. Counters

- `users.job_id` (from 100) and `employees.employee_id` (from 1000) come from PostgreSQL sequences (`@Generated('increment')`) instead of the legacy counter collection; the data migration moves each sequence past the highest migrated value.
- The schema-drift test now builds every entity of `src/modules` and checks that `migration:generate` would produce nothing. Before this, it ran with no entities registered and proved nothing; the sequence defaults it then caught were fixed here.

### D20. Scheduled jobs

- `node-cron` jobs become `@Cron` methods (`@nestjs/schedule`, docs `/application/task-scheduling`) with the legacy expressions, run in the server time zone as before. `ScheduleModule.forRootAsync` turns them off when `SCHEDULER_ENABLED=false` (the e2e suite runs the jobs directly).
- Ported with their modules: daily attendance records (Mon–Fri 09:00), auto check-out (Mon–Fri 20:00), monthly payrolls (1st, 00:00). The loan jobs come with accounting.
- Not ported: the weekly log-file cleanup and the hourly "jobs are running" log line. The app no longer writes its own log files (stdout logs and Observe, section 1), so there is nothing to clean.
- Safe on several instances without a lock (`@nestjs/locks` not added): records and payrolls are inserted with `ON CONFLICT DO NOTHING` on their unique keys, and a check-out (manual or automatic) closes a record with a conditional update in the same transaction as its payroll accrual, so a record is accrued once.
- Attendance and payroll dates keep the legacy convention: local midnight of the server time zone, stored as a timestamp.

### D21. File storage

- Avatars stay on Cloudinary and employee documents on Google Drive, behind two injectable providers (`ImageStorage`, `DocumentStorage` in `src/shared/files`), so stored URLs and file ids from the legacy data keep working. `@nestjs/storage` was not used: it has no Cloudinary or Drive disk, and moving the files elsewhere would change deployment and the stored data.
- Both call the providers' REST APIs with `fetch` (30 s timeouts; Drive calls retried on 429/500/503 like the legacy helper) instead of the `cloudinary` and `googleapis` SDKs. Drive signs in with the legacy OAuth refresh token; `GOOGLE_REDIRECT_URI` is no longer needed.
- Uploads use `FileInterceptor` / `FileFieldsInterceptor` from `@nestjs/platform-express` (docs `/http/file-upload`), in memory, with the legacy size and type limits.
- Missing credentials do not stop the app from starting; uploads then fail with the legacy 500 messages.

### D22. Responses legacy sent as raw documents

- Some legacy handlers answered the Mongoose document itself instead of a `sanitize*` shape (purchase invoices and their payments, among others). Those responses keep the document's JSON: `_id`, every field under its legacy name (`supplier`, `organization`, `products[].product`, `invoice`, ...), embedded items with their own `_id`, and `createdAt` / `updatedAt`. References are ids unless the legacy read populated them, in which case they are the same selected fields.
- `__v` is not sent: it was MongoDB's document version, which PostgreSQL rows do not have (lists already omitted it with `select('-__v')`).
