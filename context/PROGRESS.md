# Progress

| Phase | Status | Branch |
|---|---|---|
| 0 | merged | phase-0-workspace |
| 1 | merged | phase-1-core |
| 2 | merged | phase-2-db |
| 3 | merged | phase-3-server |
| 4 | merged | phase-4-web-cutover |
| 5 | merged | phase-5-web-parity |
| 6 | merged | phase-6-redesign |
| 7 | merged | phase-7-cli |
| 8 | merged | phase-8-deployment |
| 9 | merged | phase-9-landing-docs |
| 10 | approved for release | phase-10-hardening |

## Phase 0 - Workspace, gates, CI

- Work commits: 9984377 (workspace and gates), bf9c665 (CI), merged as a7d5285.
- Workspace and gate foundation: pnpm/Turbo, `apps/web`, shared TypeScript/ESLint/Vitest, changed-file scripts, build smoke, budgets, audit severity gate, and CI logs.
- Gate: lint, typecheck, test (47), build, budget (218.3/220 KB JS, 10.3/50 KB CSS), audit gate (0 high or critical). `next start` served the page from `apps/web`.
- Deviation: Next 16 Turbopack emits `server/app-paths-manifest.json` and prerendered HTML instead of `app-build-manifest.json`. The budget reads the route HTML, ignores legacy `noModule` polyfills, and keeps the manifest as a webpack fallback.
- Deviation: the provider dashboard is dynamically imported so the initial route stays under NFR-15. The Next 15 `transpilePackages: ['motion']` entry was removed because Next 16 resolves the package natively.
- Overrides: `brace-expansion@1` 1.1.22, `browserslist` 4.29.6, `source-map-js` 1.2.4, `zod` 4.6.7. These clear high advisories in dev tooling.
- Accepted: two moderate advisories in `baseline-browser-mapping` and `postcss-selector-parser`; both are dev-only and below the gate.
- Accepted findings: action tags are not SHA-pinned; `ci-run.mjs` relies on the job timeout for spawn errors; pnpm ignores the `unrs-resolver` build script; workflow-only changes skip the changed gates; an empty audit object parses as clean. All are low and deferred.
- CI: Node 24 and 26 matrix, frozen lockfile, failure logs as artifacts. Scratch workflow removed before merge.

## Phase 1 - Core package

- Work commit: 60f0178; local `--no-ff` merge into `main`.
- Added `packages/core` with shared types, zod schemas, errors, SSE parsing, URL and SSRF policy, model references, cursors, title and enhance helpers, attachment validation, and OpenAI, Anthropic, Gemini, and Ollama adapters with a registry.
- `apps/web` chat, discovery, title, and enhance routes now delegate to `@one-router/core`; valid-request streaming and payloads are unchanged.
- Gate: lint, typecheck, test (280), build, budget (218.3/220 KB JS, 10.3/50 KB CSS), audit gate (0 high or critical).
- Deviation: Gemini model names and keys are URL-encoded; titles request 3 to 6 words (FR-R6); Anthropic discovery avoids `/v1/v1` when the stored base already ends in `/v1`.
- Security: SSRF blocks literal private, loopback, link-local, metadata, mapped IPv6, NAT64, 6to4, and rebinding hostnames; localhost is allowed only for Ollama. Redirects are manual and rejected. Custom headers reject CR/LF and forbidden transport headers.
- Pen test fixed: base URL errors no longer echo credentials; upstream stream lines are capped at 1 MiB and the reader is cancelled; adapter lookup rejects inherited keys; Anthropic discovery base duplication fixed.
- Accepted: DNS rebinding through an owner-supplied public hostname remains possible because core validates literals only; resolver pinning belongs to the server phase. Routes remain unauthenticated until the auth phase. Upstream error bodies are capped at 8 KiB and returned for actionable failures.
- No new runtime dependency; zod was already pinned in the workspace lockfile.

## Phase 2 - DB package

- Work commit: 6985049; local `--no-ff` merge into `main`.
- Added `packages/db` with libSQL/Drizzle tables for users, sessions, providers, chats, messages, attachments, settings, and the migration ledger; composite owner foreign keys and a partial single-owner index.
- AES-256-GCM per-value encryption and scrypt password hashing; master key from env or `~/.one-router/encryption.key` created atomically with 0600 permissions.
- Repositories: owner-scoped CRUD, cursor pagination, decrypt-filter search, soft delete and restore, orphan cleanup, and owner seed bootstrap.
- Archive: fixed-header encrypted format with checksum, strict schema, bounded export batches, tamper and wrong-passphrase rejection; merge and replace imports remap IDs; plaintext exports omit provider secrets and reject them on import.
- Gate: lint, typecheck, test (344), build, budget (218.3/220 KB JS, 10.3/50 KB CSS), audit gate (0 high or critical; 3 moderate).
- Security: export charges decoded JSON size and verifies attachment BLOB lengths; replace import returns external attachment objects for cleanup only after commit and keeps metadata on rollback; migrations verify checksums and history.
- Accepted: Windows libSQL file handles need a test-only GC workaround before temp-directory removal; DNS rebinding and route authentication remain server-phase work; callers own external object deletion after import.
- Dependencies: `@libsql/client` for local and remote transports, `drizzle-orm` and `drizzle-kit` for typed SQL and migrations; rationale and backup/restore steps are in `packages/db/README.md`.

## Phase 3 - Server

- Work commits: bcaaac7 (server), b137cec (scratch CI); local `--no-ff` merge into `main`.
- Added `packages/server`: Hono app with request IDs, structured logs, error envelopes, security headers, CORS, CSRF, streamed body caps, auth, rate limits, and OpenAPI at `/openapi.json`.
- Auth: bootstrap owner, scrypt, hashed opaque sessions, 30-day sliding cookie, revocation on password change, forced bootstrap change, persisted lockout plus per-IP throttle, optional bearer token.
- Data: chats, messages, providers, settings, files, archive import/export; transient then DB then environment key resolution; keys masked in responses.
- Chat: `/api/chat` SSE `data: {"text":"..."}` with attachment hydration, 120-second abort, redacted upstream errors; title, enhance, and discovery with 15-second timeouts.
- Files: `POST/GET/DELETE /api/files`, MIME magic checks, encrypted external objects on filesystem or S3, sqlite fallback in development; auth-proxy URLs.
- `/v1`: OpenAI-compatible models and chat completions, `provider/model` references and aliases, streaming and non-streaming.
- Gate: lint, typecheck, test (471), integration (191), build, budget (218.3/220 KB JS, 10.3/50 KB CSS), audit gate (0 high or critical; 3 moderate).
- Security: streamed body caps stop lying `Content-Length` and chunked floods; upstream and discovery errors redacted; bearer tokens honor forced password change; session cookie slides with DB expiry.
- CI: integration job runs the server and DB suites on temp libSQL files; the scratch workflow was removed before merge.
- Deviation: the standalone server runs from TypeScript through tsx; there is no JS build artifact until packaging. Uploads cap at 10 MiB because the attachment table caps a row.
- Accepted: DNS rebinding through an owner-supplied public provider host remains core's literal-only policy; repository domain messages are returned to the owner; S3 path-style detection covers localhost and IPv4 only.
- Dependencies: `hono` and `@hono/node-server` for routing and the Node adapter, `aws4fetch` for SigV4 S3 requests, `tsx` for the standalone start script.

## Phase 4 - Web cutover

- Work commit: aed91ea; local `--no-ff` merge into `main`.
- Static export: `output: 'export'`, trailing slash, optional base path, unoptimized images; deleted the four `app/api/*` route handlers; `build-smoke.mjs` now validates `out/index.html`, the two auth pages, assets, and a client script.
- Data: React Query hooks for auth, chats, messages, providers, and settings; `lib/api.ts` wraps the server contract; `lib/sse.ts` decodes `data:` frames; no application data in localStorage (only sidebar and model preferences remain).
- Auth: login and forced change-password screens; the app layout redirects on a missing session or `mustChangePassword`; 401 and forced-change 403 clear or flip the auth cache from both queries and mutations.
- Streaming: `POST /api/chat` with `providerId` and model, optimistic assistant bubble, persistence of user and assistant messages, abort keeps the partial reply, errors render and persist a routing bubble.
- Theme is a server setting with a first-paint cookie; Google fonts removed; `motion` removed from every initial component (the dashboard still lazy-loads it) to fit NFR-15.
- E2E: Playwright Chromium against the static export and a real Hono server with a fixture provider; covers bootstrap, wrong password, forced change, streamed send, reload, logout, and the post-logout 401.
- CI: `e2e-local` job builds the export and runs the suite; the scratch workflow was removed before merge.
- Gate: lint, typecheck, test (551), build, budget (177.8/220 KB JS, 9.4/50 KB CSS), audit gate (0 high or critical; 3 moderate).
- Pen test fixed: markdown link URLs accepted `javascript:` and could break out of `href`; `safeLinkHref` allows only http, https, and mailto and escapes quotes (16 tests). Mermaid ran with `securityLevel: 'loose'` and injected its SVG; now `strict`.
- Accepted: KaTeX and Mermaid still load pinned builds from jsdelivr without SRI; P6 localizes them. Static HTML carries frame, base, and form CSP only; the script CSP belongs to the CLI host in P8. The preview static server binds all interfaces, like Hono. Chat search stays client-side over at most 100 chats.
- Deviation: temp chat, attachment upload, and AI titles move to P5; enhance is wired to the existing endpoint; new chats are titled from the first ten words; the active chat is not restored on reload.
- Dependencies: `@playwright/test` and `tsx` for browser E2E, `@hono/node-server` to boot the fixture server. Browser E2E cannot be covered by Vitest.

## Phase 5 - Web parity

- Work commit: 0228f85; local `--no-ff` merge into `main`.
- Uploads: picker, drag, and paste send files to `POST /api/files` with progress, per-file status, retry, and remove; the browser never sends base64 chat payloads, and the server hydrates declared attachment IDs by owner.
- Enhancement runs through the selected provider and model with the same URL policy as chat; preview shows before and after with apply, discard, and undo. Titles are generated after the first exchange and fall back to the first words.
- Temporary chats live in the React Query cache only, never the DB; save writes one atomic `POST /api/chats/save`, discard removes cache and files, and unsaved exit is guarded in-app plus a native unload warning.
- Sidebar: server search over encrypted titles and message content, trash with restore and permanent delete, pin, and inline rename. Archive UI exports an encrypted `.onerouter` by default, previews before import, and offers merge or replace.
- Legacy import reads the old `onerouter_*` localStorage keys, decrypts old provider keys with the old master key, previews counts, and clears only recognized keys on success when they are unchanged.
- Server additions: bounded chat search, atomic temporary save, provider-backed title and enhance, `POST /api/data/legacy`, and PDF text extraction. Core enhance no longer appends a silent suffix; a missing provider returns 400 `PROVIDER_REQUIRED`.
- Gate: lint, typecheck, test (557), build, budget (183.9/220 KB JS, 10.1/50 KB CSS), audit gate (0 high or critical; 3 moderate).
- E2E: 4 Playwright tests against the static export and a real Hono fixture provider, covering bootstrap, a temporary chat that stays out of the DB until saved, image and PDF uploads with enhancement and archive roundtrip, and search, pin, and trash. The fixture server exposes a test-only stats route.
- Deviation: the client accepts only supported image, PDF, JSON, text, Markdown, and CSV types; word-processor documents are rejected rather than forwarded. The landing counterpart exception is recorded in the P5 plan row.
- Pen test: no critical or high findings. Search is bounded to 1000 chats and 10000 messages per request with a 200-character query; file hydration is owner-scoped; legacy and archive input is schema-validated; plaintext export omits provider keys; the temporary path performs no DB writes; PDF text is capped at 200000 characters.
- Accepted: PDF parsing is CPU-bounded only by the 10 MiB upload cap; a temporary chat discarded mid-stream can re-add a cache entry until reload; DNS rebinding remains core's literal-only policy; 3 moderate dev advisories stay below the gate.
- Dependency: `unpdf` 2.2.3 for PDF text. The Node stdlib cannot parse compressed PDF streams and provider parity requires extracting text.
- CI: `ci.yml` already runs quality, integration, and e2e-local on `phase-*` pushes, so no scratch workflow was needed this phase.

## Phase 6 - Redesign

- Work commit: a8f0e26; CI promotion: c6910c0; local `--no-ff` merge into `main`.
- Gate: lint (zero errors, three known warnings), workspace types, 611 tests, both static builds and smoke, budget (184.4/220 KB JS, 6.9/50 KB CSS), audit (zero high or critical; one moderate development advisory).
- Browser gate: 27 visual/behavior tests at 1440/1024/768, 5 feature-parity E2E tests, and manual review of 36 baselines, forced password change, and generated icons. Local reruns pass without snapshot updates.
- CI: runs 46033417153/46033417155 and consolidated run 46034187695 pass Node 24/26 quality, real-DB integration, E2E, client budgets, and Windows visuals. Jobs promoted to `ci.yml`; scratch removed. Only the phase branch is pushed; `main` remains local.
- Deviation: P6 creates the static landing scaffold and interactive sample workspace; installation docs, Fumadocs, and full site SEO remain P9 scope.
- Pen test fixed: quadratic unfinished links, unbounded list/table/rich previews, escaped diagram paint URLs, dialog focus, clipped provider actions, and tab-separated heading levels. Reproductions and results: `context/QA-P6.md`.
- Accepted bounds: 1,000 preview units, 40 table columns, 20 rich blocks/equations, and 100 visible model results; refine search or copy/export full text. Complex diagram directives, sources, and escaped labels fall back to source.
- Accepted: three existing compiler/image lint warnings and the moderate dev-server advisory; no development server ships in the static export. Prior script-CSP and provider-DNS limitations are unchanged.
- Dependencies: KaTeX and Mermaid replace CDN renderers; highlight.js replaces regex highlighting; development-only Sharp generates brand rasters. No installed package or browser API supplied these capabilities.

## Phase 7 - CLI

- Work commit: 0825a4f; local `--no-ff` merge into `main`.
- Gate: lint (three known warnings), typecheck, 634 tests, build and smoke, budget (184.4/220 KB JS, 6.9/50 KB CSS), audit (zero high or critical).
- CI: runs 46125073464 and 46125073516 passed. The approximately 3.04 MB tarball installed on Windows, macOS, Ubuntu, and Node 24 Alpine. Smoke covers both bins, port fallback, UI/API-only serving, health, bootstrap, password change, reset, and session revocation.
- Deviation: CI installs and invokes the tarball with pnpm under the repository package-manager rule. The registry command is pending publication.
- Review findings:
  1. Medium, fixed: an existing database initialized with the CRLF checkout of `0000_initial.sql` failed to open with the LF package. `packages/db/src/migrate.test.ts` applies the CRLF source, reopens with LF, and checks that SQL edits still fail. Accept the alternate line-ending hash only for the initial migration.
  2. Low, accepted: the UI allows inline styles for React, KaTeX, and Mermaid. Inline Next scripts use hashes per page; the packaged Chromium login and first-password flow passed under that policy.
- Dependency: esbuild bundles workspace TypeScript into a standalone ESM CLI with split chunks. The stdlib does not bundle; the audited moderate advisory concerns esbuild's development server, which this build does not use or ship.

## Phase 8 - Docker, VPS, Vercel

- Work commits: 22b0224 (deployment), e078d27 (pinned MinIO image), 6760b74 (scratch CI removal); local `--no-ff` merge into `main`.
- Gate: lint (three known warnings), typecheck, 636 tests, build and smoke, budget (184.4/220 KB JS, 7.1/50 KB CSS), audit (zero high or critical).
- CI: runs 46129689771, 46129689815, and 46129689818 passed the workspace and CLI checks, Docker lifecycle and MinIO readiness, Ubuntu systemd smoke, and Vercel CLI build and artifact checks.
- Deviations: the upgrade test used an image built from Phase 7 source because no prior image tag exists. The owner requested removal of the phase-only workflow without adding its jobs to permanent CI; the smoke scripts remain.
- Accepted: the hosted Vercel preview was skipped and deferred by the owner. Turso and S3 round trips and HTTPS session cookies remain unverified on Vercel.

## Phase 9 - Landing, docs, README

- Work commit: 22ff148; verification updates: e82d66a and af79723; local `--no-ff` merge into `main`.
- Gate: lint (three known warnings), typecheck, 641 tests, static builds, budget, audit (zero high or critical), and 19 verified command blocks across 24 docs pages. The export passes internal link and anchor checks.
- Browser: landing interactions and baselines passed at 1440, 1024, and 768 px. The docs test passed at all three widths for search, section navigation, and clipboard copy; it also checks for off-origin requests.
- CI: workspace and browser run 46152995631; packaged CLI run 46152995574 passed on Windows, macOS, Ubuntu, and Alpine. Docker and systemd command smoke passed in 46152047036; the temporary workflow was removed.
- Accepted: registry install and uninstall examples are verified against the packaged tarball with pnpm until npm publication. The hosted docs and Vercel preview are pending deployment.
- Dependencies: Fumadocs core, UI, and MDX provide static docs, search, navigation, and copy controls; parse5 reads exported HTML for link and anchor checks. The workspace did not have equivalents.

## Phase 10 - Hardening and release

- Work through `c9a41e9`: hardening, release gates, deployment verification, provider transport compatibility, whole-data-directory recovery, and safe attachment diagnostics. Release closeout adds the stable GitHub CLI asset and aligns installation docs.
- Verification on `c9a41e9`: CI 46244319119, CLI package 46244319176, and Release verification 46244319132 passed, including hosted Turso/S3 smoke. Local changed-file gates passed with 695 tests.
- Owner approved the `main` push and release with remaining hosted browser, cold-start, and manual checks deferred. The exact release revision must still pass the automated gates. See [release evidence](RELEASE.md) for deviations and findings.
