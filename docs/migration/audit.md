# Post-migration audit (first-audit.md)

The audit charter was run against the NestJS / TypeScript / PostgreSQL / TypeORM codebase after every legacy module was cut over and `src/legacy/` was deleted. Observability (charter section 11) is out of scope: the project owner is wiring NestJS Observe and linking the app.

Status: **verified** = checked by a test or a command run on 2026-12-12; **decision** = needs the owner's call; **open** = known, not done.

## Baseline (verified)

| Check | Result |
| --- | --- |
| `npm run format:check`, `lint` (oxlint, `no-explicit-any` as error), `typecheck` (strict, `noUncheckedIndexedAccess`), `build` | Pass |
| `npm test` | 22 passed |
| `npm run test:e2e:cov` | 383 passed (33 files); coverage 91.9 % statements, 74.9 % branches, 95.6 % functions, 93.0 % lines |
| Contract test | Every registered legacy route (all nine legacy modules); the two legacy attendance routes that had no handler stay unregistered |
| Schema drift | `typeorm migration:generate --check` on a fresh database after `migration:run`: no changes. The e2e no-drift test checks every entity (the claim in the `7011780` message was first made while that test registered no entities; it was fixed later in the migration) |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit` (dev included) | 7: 2 high (`tmp`, `undici`), 1 moderate, 4 low; all through `@nestjs/mau` and `@nestjs/cli` (finding A6) |

## Findings

| ID | Severity | Area | Finding | Status |
| --- | --- | --- | --- | --- |
| A1 | High | Authorization | Any signed-in account, `customer` and `supplier` roles included, can read every customer (names, emails, phones, addresses), every organization and every employee's attendance (`GET /customers`, `/organizations`, `/attendances*`). The legacy routes checked only that the caller was logged in; the port kept that contract. Orders and invoices are scoped to the caller's organizations. | Decision: restricting these routes changes the API contract |
| A2 | Medium | Accounting | Loan approval and installment payment write journal lines whose direction disagrees with the balance moves they make (cutover log, accounting: loans). Kept as legacy wrote it. | Decision |
| A3 | Medium | Testing | No coverage thresholds existed. | Fixed: `npm run test:e2e:cov` fails below the thresholds in `vitest.config.e2e.ts` (90 / 73 / 94 / 91). There is no CI by the owner's decision, so the thresholds hold only when the script is run |
| A4 | Low | Isolation tests | Stock-out checked organization membership, but no test covered a caller outside the order's organization. | Fixed: regression test (CEO outside the organization gets 403, stock unchanged) |
| A5 | Low | Security | CORS allows every origin when `ALLOWED_ORIGINS` is unset. Auth uses bearer tokens, not cookies, so this does not enable CSRF. | Open: set `ALLOWED_ORIGINS` in production |
| A6 | Low | Dependencies | The dev-only vulnerabilities have no compatible fix: `npm audit fix` downgrades `@nestjs/cli` without clearing them, and `--force` downgrades `@nestjs/mau` to 0.0.6. Neither package ships in the runtime. | Open: wait for upstream releases |
| A7 | Low | Dependencies | Updates are available. In range: `@nestjs/terminus` 12.2.1, `jsdom` 31.2.0, `vite` 8.4.2, `helmet` 8.3.1, `@types/node` 24.19.5. Major: TypeScript 7, Vitest 5 with `@vitest/coverage-v8` 5, `helmet` 9, and `@types/node` 26 (matching the Node 26 runtime). | Decision: no upgrade applied |
| A8 | Low | Data lifecycle | Every `GET /api/v1/stats` stores a snapshot, as legacy did, so `stats_snapshots` grows with dashboard use. | Decision: retention period |
| A12 | Medium | Infrastructure | There was no container image. | Fixed: multi-stage `Dockerfile` (`node:26-alpine`, production dependencies only, unprivileged `node` user, health check on `/health`) and `.dockerignore` (no `.env` in the image). Verified: the image builds, starts in production mode against PostgreSQL, applies the migration with `DB_MIGRATIONS_RUN=true`, answers `/health`, `/ready` and 401 for guests, reports healthy, and stops on SIGTERM in about 3 s with exit code 0 |
| A9 | Low | Docs and API artifacts | The Postman collection lacked ten registered routes. The README had wrong trip statuses and the wrong trip-invoice path, and no setup instructions. `.env.example` listed Redis settings that nothing reads. | Fixed |
| A10 | Info | Stats | Dashboard figures read five production accounts by hard-coded id. This works because migrated rows keep their ids (D2). | Open: name-based configuration would need a business decision |
| A11 | Info | Reliability | No load test was run. Concurrency-sensitive flows are covered by transaction and locking tests: stock moves, transfers, invoices, payments, loan installments, trip completion, trip invoices. | Unverified under load |

## Areas reviewed without new findings

- **NestJS-first:**
  - In use: configuration `@nestjs/config` (Zod schema), validation `ValidationPipe` with class-validator, sign-in and permissions `@nestjs/authentication` / `@nestjs/authorization`, rate limiting `@nestjs/throttler`, health `@nestjs/terminus` (`/health`, `/ready`), scheduling `@nestjs/schedule`, email `@nestjs/mail` (D15), persistence `@nestjs/typeorm`.
  - File storage stays custom (D21: `@nestjs/storage` has no Cloudinary or Google Drive disk).
  - Not present because no feature needs them: queues, cache, events, WebSockets, outbox, idempotency keys.
- **Tenancy:** there are no tenants (schema.md, "Tenancy"). Organization membership (`OrganizationMembership`) scopes purchase and sale orders, invoices, stock-in and stock-out. Tests cover cross-organization refusal for organizations, purchase orders and invoices, sale orders and invoices, stock-in and stock-out.
- **Input and data exposure:**
  - Request bodies are whitelisted, so unvalidated fields are dropped.
  - List filters and keyword search apply only to the listed entity's own columns; user secrets are hidden from both.
  - Page size is capped.
  - Every 5xx except deliberate `ApiError`s answers a generic message without stack traces.
  - Foreign-key violations answer 400 or 409.
- **Background work:**
  - Scheduled jobs (attendance, payrolls, loans) are idempotent conditional writes, safe on several instances (D20).
  - E-mails sent in the background are in-process and not durable. A failure is logged and does not undo the request.
- **Lifecycle:** shutdown hooks are enabled. Keep-alive and header timeouts are set for load balancers.
- **Infrastructure:** the Docker image is finding A12. The `nest deploy` script was not changed. `docker-compose.yml` serves local and test databases.
