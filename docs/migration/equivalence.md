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
- Approach: legacy code stays in `src/legacy/` as the porting reference (not compiled, not linted). The "flag" per module is its registration in `AppModule` plus its entry in `test/contract/cutover.json`; the route contract test checks every route of every cut-over module. Production cutover is one switch after the data migration (`data-migration.md`).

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
- Deviations (NestJS docs and skills win): no `CommonModule`/`SharedModule` catch-alls (pure helpers live in plain files); no Passport strategies (`@nestjs/authentication`); no `cache`, `email` or `tenant` shared modules until a feature needs them; no empty placeholder files; no `companies` module or `add-company-id` script — the reference comes from another project (`auth-nest`), and the legacy ERP has no company/tenant concept (see `schema.md`, "Tenancy").

### D13. Referential integrity on delete

- Every legacy reference is a foreign key (`schema.md`). Required references are `RESTRICT`: deleting a row that others still need (e.g., an organization with orders or invoices) is refused with 409 instead of leaving dangling ids as the legacy app did. Optional references are `SET NULL`; embedded arrays and link tables cascade.

### D14. Data carried over by the data migration

- All business data, ids, timestamps and legacy password hashes are copied. Refresh tokens and pending reset codes are not, because their stored format changes. Users re-authenticate when their access token expires, and anyone mid-reset requests a new code.
