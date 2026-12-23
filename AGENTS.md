# FeedbackBee: agent guide

Self-hostable feedback widget (feedback.fish style) that files GitHub issues, on
the Cloudflare free tier. FeedbackBee is a child of the
[groot](https://github.com/AshikNesin/groot) boilerplate: `packages/*`, root
configs, `scripts/`, `docs/` and `.groot/` are synced from groot
(`pnpm groot:sync`); FeedbackBee's own code lives in `apps/web/`, `tests/worker/`,
`android/`, `apple/`, `react-native/`, `mobile/` and `site/`. Groot's guides start at [`docs/README.md`](./docs/README.md);
the product docs are [`docs/PRD.md`](./docs/PRD.md) and the upload contract
[`docs/CONTRACT.md`](./docs/CONTRACT.md).

Use **pnpm** for everything. Don't call `vp` directly (use `pnpm check`,
`pnpm test`, `pnpm build:client`). No npm or yarn.

## Non-negotiable rules

- **Never edit synced files for app needs.** `packages/**`, `scripts/**` (except
  `scripts/seed.ts`), `*.config.*`, `tsconfig*.json`, `.github/workflows/**`,
  `docs/**` (except `CONTRACT.md`, `DEPLOY.md`, `PRD.md`, `WIDGET.md`, `screenshots/`) come
  from groot. A real fix belongs in groot first (as `uploadPaths` was); a
  FeedbackBee-only file goes in an app-owned path or in
  `.groot/boilerplate-sync.json` → `additional_exclusions`.
- **Packages never import from `apps/`.** Apps import packages, never the reverse.
- **The upload contract is versioned.** `POST /api/v1/feedback` is called by
  shipped widgets and mobile apps. A change to its fields or responses updates
  `docs/CONTRACT.md`, the widget (`apps/web/src/server/embed/widget.js`, documented in `docs/WIDGET.md`), the
  Android SDK (`android/sdk/.../upload/`) and the Apple SDK
  (`apple/Sources/FeedbackBee/Upload/`, iOS + macOS) together; a breaking change needs a new
  version path. It answers CORS `*` (`openCorsPaths`) and sets its own size
  caps (`uploadPaths`) in `app.ts`.
- **GitHub auth uses one GitHub App per deployment**, registered from the
  Dashboard Settings manifest. `FEEDBACKBEE_ENCRYPTION_KEY` is a required random
  base64-encoded 32-byte Worker secret used to encrypt the App private key in
  D1; keep it outside D1 and backups. Never accept manually pasted GitHub
  credentials. App installation tokens stay in memory and are refreshed as
  needed. Projects store only `owner/repo`.
- **Reporter data never reaches GitHub.** `email`, `reporter_name`,
  `reporter_id`, `metadata` and `url` stay in D1 and the dashboard
  (`lib/github.ts` `issueBody`, pinned by tests).
- **Migrations: Drizzle only.** Edit `apps/web/src/server/db/schema.ts`, run
  `pnpm db:generate`, commit `apps/web/drizzle/`. Never edit an applied
  migration. Pending migrations apply on the Worker's first request
  (`worker/boot.ts`).
- **`wrangler.jsonc` is the self-host template: no account-specific ids.**
  D1 and R2 are provisioned by `wrangler deploy` / the Deploy button and reused
  after; never commit a `database_id` (decline wrangler's write-back) or a
  personal route/domain.
- **No database transactions.** D1 has none; group writes with
  `batch([...])` / `batchAll()` from `db/index.ts`.
- **Never edit `apps/web/src/server/generated/`.** Edit `embed/widget.js`, then
  `pnpm build:embed` regenerates `embed_js.ts` plus the vendored bundles from
  pinned devDependencies (`capture_js.ts` ← `modern-screenshot`, `record_js.ts`
  ← `@rrweb/record`, `player_js.ts` ← `rrweb-player`).
- **A change to a managed surface needs a changeset** (`pnpm changeset`, or a
  reason under `.no-release/`); `pnpm check:changesets` enforces it.

## Rules and their enforcers

R1 to R11 are groot's lint rules in `scripts/lint/boundaries.ts` (synced), run
by `pnpm check`.

| Rule                                                                               | Enforcer                               |
| ---------------------------------------------------------------------------------- | -------------------------------------- |
| Packages never import from `apps/`.                                                | R1                                     |
| `packages/core/src` uses Web APIs, not `node:` modules.                            | R2                                     |
| Read env through core `env`, never `process.env`.                                  | R3                                     |
| Import `cn` from `@groot/ui/lib/utils`.                                            | R4                                     |
| Render breadcrumbs with `Breadcrumbs` from `@groot/ui/breadcrumb`.                 | R5a, R5b, R5c                          |
| UI primitives (Base UI, Radix, cmdk) only in `packages/ui`; pages use `@groot/ui`. | R10                                    |
| No transactions in `packages/`; D1 has none.                                       | R7                                     |
| Only `bootstrap()` sets `db`; never open a driver outside `db/`.                   | R8a, R8b                               |
| Only the session guard sets the `SESSION_INVALID` code.                            | R9                                     |
| Use `dayjs` for date arithmetic and part extraction.                               | R11                                    |
| UI colors come from design tokens.                                                 | `pnpm check:tokens`                    |
| Every GitHub Action is pinned to a commit SHA, never a tag.                        | `pnpm check:action-pinning`            |
| Code and every test under `tests/` typecheck (`tests/worker` via `typecheck:app`). | `pnpm verify:static`                   |
| No unused file or export.                                                          | `pnpm check:dead`                      |
| Every path, link and `pnpm` script a FeedbackBee doc names exists.                 | `pnpm check:doc-refs`                  |
| Never edit an applied migration.                                                   | `pnpm check:migrations-immutable`      |
| Change a `schema.ts`, then commit `pnpm db:generate`'s SQL.                        | Migrations gate in `scripts/gates.mjs` |

## Runtime

Production is Cloudflare Workers (`apps/web/src/server/entry.worker.ts`): D1,
the `MEDIA` R2 bucket, Static Assets for the dashboard SPA. Configure the
required `FEEDBACKBEE_ENCRYPTION_KEY` secret before registering or using the GitHub
App. `worker/boot.ts` fills groot's `JWT_SECRET_KEY` / `ADMIN_AUTH_KEY` from
core's `kv` table when unset (an `ADMIN_AUTH_KEY` under core's 32-character
minimum counts as unset) and `ORIGIN` from the first request;
production should set `ORIGIN` explicitly to its canonical HTTPS URL for GitHub
App registration callbacks. Local registration also needs an HTTPS tunnel and
an explicit tunnel `ORIGIN`.

Services never read Workers bindings. Database access is Drizzle's query
builder on groot's `db` (`import { db, batch, … } from "../../db"`); media goes
through `runtime().media` (`lib/media.ts`): R2 streaming on Workers, groot's
local-disk storage adapter on Node. Not groot's `StorageAdapter` on Workers: it
buffers, and a 200 MB recording exceeds the 128 MB memory ceiling.

`pnpm dev` runs the same app on Node (SQLite in `data/`, uploads in `local/`);
`pnpm dev:worker` runs the real Worker locally.

## Auth

groot core: email + password (PBKDF2) with a JWT cookie, plus passkeys. Core has
no sign-up, so `api/auth/first-owner.ts` runs in front of
`POST /api/v1/auth/login`: while there are no users, the first sign-in creates
one with its credentials. The dashboard API (`/api/v1/projects…`) sits behind
`jwtAuthMiddleware`.

## Principles

- Thin Hono routes (`api/<feature>/<feature>.routes.ts`): parse/validate with
  Zod (`<feature>.schema.ts`), delegate to `<feature>.service.ts`, return
  `ok(c, data)`; throw `Boom` errors for failures.
- Validate untrusted input once, at the boundary. Trust internal types.
- Client code by feature (`apps/web/src/client/features/<feature>/`), pages in
  `pages/`, primitives from `@groot/ui`, chrome from `@groot/shell`
  (`pnpm check:tokens` enforces the DLS, see `docs/features/dls.md`). Response
  types come type-only from `apps/web/src/server/wire-types.ts`.
- TanStack Query for server state; list filters and the open report live in
  the URL (nuqs).
- Free-tier ceilings matter: no queues, no Durable Objects, batch D1 writes,
  media caps enforced in code. groot's job queue is off (`config.ts`).

## Surfaces

- `/`: the website (`site/`, served from Static Assets by `worker/static-assets.ts`)
- `/app`: dashboard SPA (`/app/projects`, `/app/projects/:slug?feedback=<id>`, `/app/settings`,
  `/app/login`); the old unprefixed paths 301 here
- `/api/v1/feedback`: public multipart submit (docs/CONTRACT.md)
- `/api/v1/auth/*`, `/api/v1/passkey/*`: groot auth
- `/api/v1/projects/*`, `/api/v1/settings`: dashboard API (also used by the
  owner's mobile apps in `mobile/`, with `Authorization: Bearer`)
- `/embed.js`: the widget (reads `data-project`, `data-endpoint`, `data-position`)
- `/embed-capture.js`, `/embed-record.js`: libraries the widget lazy-loads
- `/f/<key>`: public media · `/replay/<key>`: session replay viewer (`/replay-player.js`)
- `/demo`: demo page exercising the widget · `/health`, `/ready`: probes
- `site/`: the website, laid out like 404less's: `layout.html` + `pages/*.html` +
  `assets/`, assembled by `site/build.mjs` into `dist/client/` next to the SPA
  (whose `index.html` becomes `dist/client/app.html`). `pnpm build:client` builds both.

## Commands

- `pnpm dev`: Node + Vite HMR at `/app` (sign in with demo@example.com / demo@example.com); the
  website is only in `pnpm dev:worker` and builds
- `pnpm dev:worker`: build the SPA, run the Worker in workerd (:8787)
- `pnpm test:worker`: FeedbackBee's integration suite in workerd (the main safety net)
- `pnpm test` / `pnpm test:client`: groot's Node and client suites
- `pnpm typecheck` · `pnpm check` · `pnpm check:tokens` · `pnpm check:worker`
- `pnpm build:embed`: after editing `embed/widget.js` or bumping a vendored library
- `pnpm db:generate`: after a schema change
- `pnpm deploy:worker`: build + `wrangler deploy` (migrations apply on first request)
- `pnpm groot:check` / `pnpm groot:sync`: boilerplate updates
- Android: `cd android && ./gradlew :sdk:assembleRelease :app:assembleDebug :sdk:testReleaseUnitTest`
- iOS + macOS: `cd apple && swift test` (core on Linux; on a Mac it also builds the AppKit layer);
  the UIKit layer builds with
  `xcodebuild build -scheme FeedbackBee -destination "generic/platform=iOS Simulator"`
- Mobile apps (`mobile/README.md`): `cd mobile/android && ./gradlew :app:testDebugUnitTest :app:assembleRelease`;
  `cd mobile/ios/Core && swift test` (Linux too); the iOS app builds in Xcode 16+
  (`mobile/ios/FeedbackBee.xcodeproj`), `mobile/ios/screenshots.sh` on a Mac
- React Native: `cd react-native && pnpm install --ignore-workspace && pnpm typecheck && pnpm codegen`.
  It vendors `apple/` and `android/` sources (`pnpm vendor`); a native SDK API change
  may need its bridge (`react-native/ios`, `react-native/android`) updated too
