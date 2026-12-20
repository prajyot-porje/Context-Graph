# ContextGraph

Personal context shared across AI tools through an authenticated MCP server. A new account sees guided setup, not an empty graph.

## The working flow

Sign in → choose Claude or ChatGPT → configure the connector → copy the setup prompt → review and approve facts in the client → review/edit the received draft in ContextGraph → save → dashboard.

Connecting does not expose a client's native memories to our server. The client proposes information available in its conversation; no complete export is promised. Imports are drafts until saved on the website. A compact manual context editor and line-based paste/export path are available when a client has no useful memories or cannot connect. Existing accounts with meaningful context open the dashboard directly.

## Workspace navigation

Graph and Notes are separate sidebar views of the same saved context. The sidebar also keeps your context scopes, import/resume action, Connections, capture status, Settings, and theme control together. Returning users manage clients in Connections; new accounts retain the focused setup flow. Settings opens in a closable dialog over the current workspace and asks before discarding unsaved profile edits. The graph fits initially and restores your camera when you return during the same application session.

## Development

Use Node.js 22.13+ (or current Node.js 24 LTS), npm, and a Supabase PostgreSQL database. Better Auth owns identity; app queries run on the server through typed pg helpers in lib/db.ts. No browser access to private Supabase tables is needed.

1. Run `npm ci`.
2. Copy `.env.example` to `.env.local` and supply your database, auth secret, stable public URL, and provider credentials.
3. Prepare the database as described below.
4. Run `npm run dev`.

Email verification uses a dedicated personal Gmail sender through TLS SMTP. Configure GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD; no purchased domain is required. Follow [the authentication setup guide](docs/authentication-setup.md) for local/Vercel settings, migration, App Password creation and smoke tests. OTPs are never logged as a substitute for delivery. Google login appears only when both Google credentials exist. Its redirect URL is `{BETTER_AUTH_URL}/api/auth/callback/google`.

Automatic capture uses Gemini when configured, then OpenRouter. Their quotas and charges are independent of ContextGraph. Failed processing retains queued notes and exposes retry in Settings. Reviewed structured/manual imports do not require a model call.

## Database setup and upgrade

Back up an existing database before upgrading. Do not apply the fresh-install auth snapshot over a populated database.

Fresh database:

1. Apply `supabase/2026-10-30-auth-schema.sql` (exact Better Auth 1.7.14 schema).
2. Apply `supabase/schema.sql` (application snapshot including recovery changes).
3. Apply `supabase/2026-10-30-oauth.sql` (idempotent OAuth tables/indexes and RLS backstops).

Existing database:

1. Set SUPABASE_DATABASE_URL and BETTER_AUTH_SECRET explicitly in your shell. The migration runner does not automatically load .env.local.
2. Run `npx tsx scripts/migrate-recovery.mts`. This is a dry run; review `.test-output/auth-upgrade.sql` and any unsafe-schema warnings.
3. After backup/review, run `npx tsx scripts/migrate-recovery.mts --apply`.

The runner uses the pinned provider's actual migration definitions, then applies the checked-in additive OAuth and application changes. Context, entries, identities, and API keys are preserved. RLS has no browser policies; the server database role must be permitted to access these tables. Keep the PostgreSQL connection secret server-side. No Supabase Auth/JWT bridge is introduced.

The upgrade also applies `2026-10-30-legacy-uniqueness.sql`: older live schemas can lack the scope/key-owner uniqueness present in fresh installs. Duplicate legacy rows cause this migration to fail for review; it never deletes or merges them automatically.

The old wizard finalization/parser endpoints return HTTP 410. `/onboarding` redirects to `/connect`; no reachable endpoint resets a user's graph during setup.

## Connecting clients

The canonical remote endpoint is `{BETTER_AUTH_URL}/api/mcp`. Set BETTER_AUTH_URL and NEXT_PUBLIC_APP_URL to the same stable deployment URL. Preview URLs are resolved consistently for issuer, resource metadata, and displayed instructions.

- Claude web: add a custom remote connector, choose OAuth, authorize ContextGraph, and enable it in the conversation.
- ChatGPT web: add/install a custom MCP plugin with OAuth and enable it in the conversation. Account/workspace permissions may restrict this feature.
- Existing terminal clients: send an API key in `x-api-key` or a Bearer header. Generate/replace the key in Settings; imports never rotate it.

Do not put API keys in query strings. That legacy authentication path was retired; migrate those clients to OAuth or header auth and replace previously exposed keys. A masked prefix cannot be copied as a working credential.

Official client setup instructions are linked in the app. MCP instruction/approval guidance was checked November 2, 2026. The local test suite verifies actual OAuth and MCP protocol exchanges using fixture clients, not the vendors' hosted chat UIs. Hosted Claude/ChatGPT compatibility must also be smoke-tested on the target account and a reachable HTTPS deployment before calling that deployment verified.

OAuth uses authorization code + PKCE, exact registered callbacks, resource/audience-bound tokens, read/write scopes, refresh, and revocation. Dynamic registration is enabled for external clients and binds registrations to the ContextGraph MCP resource. Read-only discovery metadata is public; tool execution never accepts browser cookies as MCP authorization. Client names are self-reported, not verified vendor identities.

Capture is an explicit one-time account opt-in on the OAuth consent screen or Connect/Settings. Subsequent connections preserve that choice, including pauses. Historical imports are optional and still require approval and website review. No system-prompt copy/paste is needed for ongoing capture. Hosts decide whether to invoke tools and may require their own approvals; OAuth cannot observe all messages or synchronize native memories.

The upgrade applies `supabase/2026-11-02-capture-consent.sql` before running the new application. It adds consent timestamps, disables legacy capture without recorded consent, and extends the note-kind constraint. It preserves all saved notes. Do not infer opt-in from the previous default-enabled value.

For an otherwise up-to-date database, `node --env-file=.env.local --import tsx scripts/prepare-capture.mts` rehearses only this migration and rolls back. Add `--apply` to commit it. The command verifies certificate-validated client TLS, schema changes and preserved row counts; reports contain no credentials or private note text.

## Tools and memory

- `contextgraph_setup(attempt_id)` returns reviewed-import instructions without receiving facts.
- `submit_context_import(attempt_id, notes)` receives a bounded draft only after the model has obtained permission; website review is the enforceable commit boundary.
- `get_context(scope?)` returns approved core context and active notes within one approximate token budget.
- `remember(text, kind?, scope?)` queues ordinary facts after one-time account capture consent, even with an empty graph; the user can pause it. `future_idea` preserves tentative plans under a known project’s `future-scope`, or `me/future-scope` when unknown.
- `recall(query)` performs keyword search and returns note IDs.
- `resolve(entry_id)` removes an open problem from active context while retaining its history.
- `forget(entry_id)` deletes a note. The dashboard supports note and node deletion too.
- `list_nodes()` returns graph structure. Legacy `save_context` calls remain accepted but are not advertised.

Imports are atomic, reviewed, source-attributed, and deduplicated. Background processing uses leased work claims, idempotent writes, bounded retries, and an awaited Next.js after() promise. A daily cron is a safety net; no sub-daily Vercel Hobby schedule is required. Dashboard updates use authenticated refresh, not an anon-key realtime subscription blocked by RLS.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm test` includes real PostgreSQL integration tests using a temporary embedded PostgreSQL cluster on an available loopback port. `npm run test:e2e` starts a separate temporary cluster on an available loopback port, a capture-only model/OTP retrieval fixture on 3101 and SMTP fixture on 3102, and Next.js on 3100. These fixtures override database/auth/provider configuration before importing the app; they never read production data or send real emails/model calls. They do not create a production auth bypass. Both clusters are disposable. Ports must be available. On Linux, run as a normal user rather than root.

Set `TEST_APP_PORT` to an available loopback port if another application uses 3100. Keep that value in the same shell for the build and browser suite. Browser tests always start their own isolated server.

For browser checks against an optimized build, run `node --import tsx scripts/build-test.mts`, set `TEST_APP_MODE=production`, then run `npm run test:e2e`. The fixture starts the optimized app from `.next-build` using isolated configuration. Use this build for local and CI verification only.

Screenshots, logs, and traces are written under `.test-output`, `test-results`, and `playwright-report` and are ignored by Git. The `ci` job runs lint, unit/database tests, and Chromium against the optimized build. Browser scenarios cover manual setup and resume, signup and login, OAuth consent, refresh and revocation, draft review, cross-client recall, deletion, mobile layout, and access controls. Actual Google OAuth and vendor chat UIs need separate account-authorized smoke tests.

## Release checklist

- Require the GitHub `ci` check on `main` after confirming it passes. Vercel builds a preview for each PR and deploys `main`. After a successful Vercel production deployment, the `Production smoke` workflow checks the public homepage, login, and MCP discovery metadata. It can also be run manually from the Actions tab.
- Apply and verify the additive migrations against an isolated copy first.
- Configure stable auth/public URLs, secrets, Gmail SMTP sender/App Password, Google callback if enabled, model credentials, and CRON_SECRET.
- Deploy to preview; verify a new account, reviewed import, and cross-client retrieval with the real Claude/ChatGPT accounts available to you.
- Check that pending/error states and revocation behave truthfully; only then promote production.
- Roll back application code to a compatible build if needed. Keep additive schema and newly saved user data; do not “roll back” by deleting imported memories.

## Scope and remaining product work

One personal graph per account. Account fields are read-only in this demo; account deletion and downloadable export are not implemented and are not presented as working controls. Semantic search, fuzzy superseding, teams, multiple graph workspaces, public sharing, directories, marketplace packaging, and digital twin remain deferred. See PRODUCT.md, ARCHITECTURE.md, DESIGN.md, and ROADMAP.md for their separate responsibilities.
