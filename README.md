# SaaS Analytics

A local-first analytics platform in a pnpm and Turborepo monorepo.

See the [sprint plan](SPRINT_PLAN.md) for the development roadmap and current progress.

## Requirements

- Node.js 24 or newer (the CI workflow uses Node.js 26).
- pnpm 11.25.0, as specified in the root `package.json`.
- Docker Desktop or Docker Engine with Docker Compose.

## Local development

From the repository root, install the dependencies:

```sh
pnpm install --frozen-lockfile
```

Create the local environment files from the examples. On PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

On macOS or Linux:

```sh
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Keep existing local environment files if you have already customized them.
The API validates `API_PORT`, `DATABASE_URL`, `API_ORIGIN` and `WEB_ORIGIN` during startup. The web
application validates `NEXT_PUBLIC_API_URL` and defaults to `http://localhost:3002`.

Start PostgreSQL, apply the initial migration and verify the connection:

```sh
docker compose up -d --wait postgres
pnpm --filter api db:migrate:deploy
pnpm --filter api db:generate
pnpm --filter api db:check
```

Start the API and web application in separate terminals:

```sh
pnpm --filter api dev
```

```sh
pnpm --filter web dev
```

| Address                         | Purpose                                  |
| ------------------------------- | ---------------------------------------- |
| http://localhost:3000           | Web system status page                   |
| http://localhost:3000/register  | Create an account and personal workspace |
| http://localhost:3000/login     | Sign in to the workspace                 |
| http://localhost:3000/projects  | Project list and settings                |
| http://localhost:3002/health    | API readiness and database connection    |
| http://localhost:3002/docs      | Swagger UI                               |
| http://localhost:3002/docs-json | OpenAPI document                         |
| localhost:5432                  | PostgreSQL                               |

The status page fetches the health endpoint on the server for each request.
Select **Check again** to refresh the live status. It distinguishes a healthy
API, an unavailable database and an unavailable API response.

## Sprint 01 acceptance and smoke tests

With both applications and PostgreSQL running, verify the healthy state:

```sh
pnpm test healthy
```

Stop PostgreSQL while leaving the API and web application running:

```sh
docker compose stop postgres
pnpm test degraded
```

`GET /health` returns HTTP 503 with `{"status":"error","database":"down"}`.
The status page reports that the database is unavailable.

Restart the database and verify recovery without restarting the applications:

```sh
docker compose up -d --wait postgres
pnpm test healthy
```

`GET /health` returns HTTP 200 with `{"status":"ok","database":"up"}`.
The status page reports that all systems are operational.

Stop the API while leaving web running to verify the remaining status:

```sh
pnpm test unavailable
```

These smoke tests use the default ports from the environment examples.
For custom ports, pass the API and web base URLs after the expected status.
They verify the HTTP status, response body, rendered web page and OpenAPI
health documentation.

## Build and verification

```sh
pnpm format:check
pnpm lint
pnpm check-types
pnpm build
```

Run the compiled API and web application in separate terminals:

```sh
pnpm --filter api start
```

```sh
pnpm --filter web start
```

The GitHub Actions [CI workflow](.github/workflows/ci.yml) installs frozen
dependencies, checks formatting, lint and types, builds the workspace, starts
PostgreSQL, applies migrations and runs account persistence, authentication,
project access and health recovery tests.
It runs on pushes to `develop`, pull requests to `develop` or `master`, and
manual dispatches.

## PostgreSQL and Prisma

The Compose service uses the example local database credentials and stores data
in a named volume. Its port is published on localhost only. Prisma schema and
SQL migrations live in `apps/api/prisma`. The generated client is a local build
artifact.

When changing the schema locally, run:

```sh
pnpm --filter api db:migrate:dev --name <name>
pnpm --filter api db:generate
```

Review the SQL migration before committing it. Use `pnpm --filter api db:migrate:deploy`
to apply committed migrations to other environments and
`pnpm --filter api db:migrate:status` to inspect their status. The initial
migration establishes the migration history. The accounts and projects migration
creates `User`, `Organization`, `Member`, `Project` and `Session` with foreign
keys and uniqueness constraints.

### Account persistence

`AccountsService.createAccount` normalizes the account email and accepts a prepared
password hash. It creates the user, a personal organization and its OWNER
membership in one transaction. Sessions store token hashes and expiry timestamps.
Projects belong to an organization and have a unique public ingestion key.

With PostgreSQL running and migrations applied, verify the account models and
the registration transaction using synthetic records:

```sh
pnpm --filter api build
pnpm --filter api test:accounts
```

The test checks duplicate registrations, membership uniqueness, projects and
sessions, then deletes the records it created.

## Authentication and sessions

The API exposes the following routes in Swagger at `http://localhost:3002/docs`.

| Route                 | Request             | Result                                          |
| --------------------- | ------------------- | ----------------------------------------------- |
| `POST /auth/register` | `email`, `password` | 201, new user and personal organization         |
| `POST /auth/login`    | `email`, `password` | 200, user and HttpOnly session cookie           |
| `GET /auth/me`        | Session cookie      | 200, current user or 401 for an invalid session |
| `POST /auth/logout`   | Session cookie      | 204, session revoked and cookie cleared         |

Register with a password of 15 to 128 characters, then sign in separately.
Passwords are hashed with Argon2id. Sessions expire after seven days, their
random tokens are stored in the `analytics_session` HttpOnly, SameSite=Lax,
host-only cookie, and only SHA-256 token hashes are persisted in the database.
A new login revokes the previous session from the same browser. Logout revokes
the session in the database, and expired or revoked sessions return 401.

Send the header `X-CSRF-Protection: 1` with every state-changing request. Browser
requests must originate from `WEB_ORIGIN` (default `http://localhost:3000`) or
`API_ORIGIN` (default `http://localhost:3002`). Other origins and missing CSRF
headers are rejected. Frontend fetch requests to the API use `credentials: "include"`.
The custom-header CSRF defense relies on exact CORS origins, as described in the
[OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html#employing-custom-request-headers-for-ajaxapi).
For deployment, configure HTTPS origins on the same site so the session cookie
is sent with `Secure` enabled. The default HTTP origins are for local development.

With PostgreSQL running, apply the migrations, build and run the integration test:

```sh
pnpm --filter api db:migrate:deploy
pnpm --filter api build
pnpm --filter api test:auth
```

The test exercises the actual Fastify routes, CORS, CSRF protection, registration,
login, token rotation, session expiry, logout and Swagger documentation. It creates
synthetic accounts and removes them after the run.

## Projects and public ingestion keys

Sign in before using the project endpoints in Swagger. The existing session
cookie authenticates all requests. Send `X-CSRF-Protection: 1` for POST requests.

| Route                           | Request                  | Result                                              |
| ------------------------------- | ------------------------ | --------------------------------------------------- |
| `GET /organizations`            | Session cookie           | 200, accessible organizations with membership roles |
| `GET /projects`                 | Session cookie           | 200, accessible project summaries                   |
| `POST /projects`                | `organizationId`, `name` | 201, new project and its public key                 |
| `GET /projects/:id`             | Project ID               | 200, project details including current public key   |
| `POST /projects/:id/rotate-key` | Project ID               | 200, project details with a replacement public key  |

Use the organization ID from `GET /organizations` when creating a project.
Project names are trimmed and must contain 1 to 120 characters. Organization
members can list and read their projects. Creating projects or rotating their
keys requires an OWNER membership. An inaccessible organization or project
returns 404, including when owner access is required for a mutation. All access
checks use the authenticated user's ID and database membership.

The API generates unique keys with a `pk_` prefix followed by 32 cryptographically
random bytes encoded as Base64URL. Project creation and key rotation return the
current key. Rotation replaces the previous key in PostgreSQL immediately. The
key authorizes event ingestion only through `POST /events`. Project reads and
mutations require an authenticated user session.

With PostgreSQL running and migrations applied, verify project isolation and key
rotation using synthetic accounts:

```sh
pnpm --filter api build
pnpm --filter api test:projects
```

The test checks two accounts, scoped project lists, cross-organization access,
OWNER-only writes, key replacement, CSRF, session revocation and Swagger. Test
accounts and their projects are removed afterwards.

## Web workspace

Run the API and Next.js app as described in Local development, then open
`http://localhost:3000/register` to create an account. Successful registration
signs the user in and opens the project workspace. Existing users can sign in
at `/login`.

The Projects page lists projects available to the authenticated user and the
organizations in which they can create projects. Enter a project name, choose
an owned organization and select **Create project**. The project settings page
shows its public ingestion key and offers copying and, for organization owners,
confirmed key rotation. Signing out revokes the API session and returns to the
sign-in page. The workspace redirects expired or missing sessions to sign-in.

The browser sends API requests with credentials and the required CSRF header.
Session tokens remain in the API's HttpOnly cookie. API authorization and
organization membership remain the source of truth for access. Use matching
`NEXT_PUBLIC_API_URL`, `API_ORIGIN`, and `WEB_ORIGIN` settings for local or custom
origins.

To verify the interface, create two accounts, create a project with each account,
check that their project lists are isolated, rotate a key in its settings and
sign out. An unauthenticated visit to `/projects` returns to the sign-in page.

## Sprint 02 acceptance (Supertest)

With PostgreSQL running, apply the migrations, build the API and run the
end-to-end suite:

```sh
docker compose up -d --wait postgres
pnpm --filter api db:migrate:deploy
pnpm --filter api build
pnpm --filter api test:e2e
```

Supertest starts the actual NestJS/Fastify HTTP server on an available loopback
port and uses separate cookie jars for independent clients. The suite verifies:

- Repeating registration with the same normalized email returns 409 and keeps
  exactly one user and personal organization.
- Logout clears the cookie, removes its session from PostgreSQL, and returns 401
  when the previous cookie is replayed. Expired sessions are also rejected.
- Two signed-in users can create and read their own projects. A direct request
  for another user's project ID returns 404, and cross-organization creation
  and key rotation are rejected. Logging out one user leaves the other signed in.

The test uses synthetic accounts and removes only its test-created records.
It closes the temporary HTTP server and Prisma connection at the end. Existing
locally running API and web servers can stay running. The CI workflow runs the
same suite after building the API and applying migrations.

Stop the local servers with Ctrl+C and stop the database with
`docker compose down`. The named volume preserves PostgreSQL data between runs.

## Event ingestion contract (03.1)

`POST /events` accepts an `application/json` event and identifies the project
using the `X-Project-Key` header. The public ingestion key is available in
project settings. The shared `EventInput`, `EventIngestionHeaders` and
`EventReceipt` types are exported by `@repo/shared`.

```json
{
  "eventId": "65a8891d-5803-4f4a-9b97-79cccaa1c49a",
  "name": "page_view",
  "visitorId": "b0949e83-ec24-4b6a-9f4e-5db8c99a1cb4",
  "sessionId": "d429c319-ddec-4e53-80d4-85c812c1f535",
  "path": "/pricing",
  "occurredAt": "2026-01-01T12:00:00.000Z",
  "properties": { "source": "navigation", "returning": false }
}
```

The contract specifies UUID identifiers, a non-blank event name of up to 64
characters, a page path of up to 2048 characters beginning with `/` and without
a query or fragment, and an ISO 8601 UTC timestamp. Optional `properties`
contains up to 20 keys of 1–64 characters with scalar values (strings up to
256 characters, numbers, booleans or null). The request size limit is 32 KiB.
Exclude personal and sensitive data from event properties. Reuse the same
event ID when retrying delivery to the same project.

The receipt is `{ "eventId": "...", "status": "stored" }` (201)
after insertion, or status `duplicate` (200) for an existing event. Swagger
also describes validation, authorization, payload, media type, rate limit
and storage errors.

Open `http://localhost:3002/docs` and expand `POST /events` under `events`
to inspect the schema, examples and responses. Verify the generated contract
and HTTP behavior with:

```sh
pnpm --filter api build
pnpm --filter api test:events-contract
```

## Event storage (03.2)

The PostgreSQL `Event` table uses `(projectId, eventId)` as its primary key
and an index on `(projectId, occurredAt)`. Timestamps use `timestamptz`
with millisecond precision, optional properties use JSONB, and project
deletion cascades to its events.

`EventRepository` is the internal NestJS storage interface. `insert` returns
whether a new row was inserted, including on concurrent retries of the same
event ID. `findByTimeRange` reads one project's events in chronological order
for a half-open interval `[from, to)`. Callers must authorize the project and
validate events before using the repository. The public HTTP endpoint uses it
to store validated events and acknowledge duplicates.

Apply the migration and verify storage against PostgreSQL:

```sh
pnpm --filter api db:migrate:deploy
pnpm --filter api build
pnpm --filter api test:events-persistence
```

The test exercises concurrent insertion, project isolation, timestamp boundaries,
optional properties, foreign keys and cascading deletion with synthetic records.

## Event request validation (03.3)

`POST /events` resolves the project using its current `X-Project-Key` value in
PostgreSQL. Missing, malformed, unknown and rotated-out keys return 401. The
JSON parser enforces a 32 KiB raw request limit for this route (413), and
unsupported media types return 415. Invalid fields and timestamps return 400.
The endpoint accepts events from the preceding 7 days and up to 5 minutes into
the future, with UTC timestamps containing seconds and optional milliseconds.
Properties must be a flat object with non-blank keys and finite scalar values.
Common sensitive property names and email-like text are rejected. Senders must
exclude all personal and sensitive information from their events.

To try validation in Swagger, authorize with a current project key and replace
the example `occurredAt` with the current UTC time. A valid new event returns
201 and a repeated event ID returns 200.

The `pnpm --filter api test:events-contract` suite now exercises key lookup and
rotation, raw payload size boundaries, media types, required and unknown fields,
property limits, timestamp bounds and access to protected routes.

## Browser event ingestion (03.4)

The event route permits cross-origin POST requests from browser SDKs using
`Content-Type` and `X-Project-Key`. The response allows any origin with
credentials disabled. Account and project management retain their configured
origin allowlist and CSRF protection.

Each project has a budget of 120 requests per 60-second window in a single API
process. Requests with a resolved project key that reach the ingestion handler
consume the budget, including duplicates and invalid event data. Rotation
preserves the project's budget. The limiter resets on API restart and responds
with 429 and a `Retry-After` header when the budget is exhausted. Browser
clients can read this header through CORS. The limit is process-local.

With the API running, use Swagger or send a synthetic event from a browser:

```js
const event = {
  eventId: crypto.randomUUID(),
  name: "page_view",
  visitorId: crypto.randomUUID(),
  sessionId: crypto.randomUUID(),
  path: "/pricing",
  occurredAt: new Date().toISOString(),
};
const send = () =>
  fetch("http://localhost:3002/events", {
    method: "POST",
    credentials: "omit",
    headers: {
      "Content-Type": "application/json",
      "X-Project-Key": "<current project key>",
    },
    body: JSON.stringify(event),
  });
```

Call `send()` twice with the same event. The first call returns 201 with
`status: "stored"` after PostgreSQL commits the insert, and the second returns
200 with `status: "duplicate"`. Concurrent retries still create a single row.
Storage failures return 503 without a success receipt. The event contract test
covers these behaviors, preflight, project isolation and the request limit.

## Sprint 03 acceptance (Supertest)

Run the end-to-end ingestion test with PostgreSQL running:

```sh
docker compose up -d --wait postgres
pnpm --filter api db:migrate:deploy
pnpm --filter api build
pnpm --filter api test:events-e2e
```

The suite starts a temporary HTTP server on an available loopback port and
registers a synthetic account. It signs in, creates two projects using the
management API and sends `page_view` and `signup` events as an independent
browser SDK client. It verifies:

- Concurrent requests with the same event ID return 201 and 200 and persist
  exactly one record, with the original event fields intact.
- Missing or invalid keys return 401, a payload exceeding 32 KiB returns 413,
  and rejected requests create no records.
- The public key cannot read account or project data. Replacing the key through
  the authenticated owner API revokes the old key and enables the new one.
- Requests beyond the project limit return 429 with `Retry-After`, and the other
  project can still accept events. The same event ID is independent per project.

The suite checks the stored records in PostgreSQL and removes its synthetic
account, projects and events when finished. CI runs the same acceptance tests.

## Browser SDK (04.1)

Build the TypeScript SDK and its Rollup bundles:

```sh
pnpm --filter @repo/sdk build
```

The ESM entry point of `@repo/sdk` resolves to `packages/sdk/dist/sdk.js`, with
TypeScript declarations in `dist/index.d.ts`. The `dist/sdk.iife.js` bundle can
also be loaded directly in a browser using a script tag and exposes the same
functions through the global `SaasAnalytics` object.

```ts
import { init, track } from "@repo/sdk";

init({
  apiUrl: "http://localhost:3002",
  projectKey: "<current project key>",
});

await track("signup", { source: "pricing", completed: true });
```

`init` returns whether the configuration is usable in the browser. `track`
and `page` return promises that resolve to `true` after a matching event receipt
or `false` on failed delivery. Each request sends a random event ID, the current
page path, UTC timestamp and browser identifiers using `fetch` with credentials
omitted. Pass only synthetic or non-sensitive analytics properties.

## Browser identity and collection controls (04.2)

The SDK stores a random visitor ID, session ID and last event activity in
`localStorage` on the website's origin. The storage scope includes the API
URL and public project key, so another project or a replacement key gets its
own identifiers. Reloading the page preserves the IDs. The first event at or
after 30 minutes without event activity receives a new session ID and keeps
the visitor ID. If storage is blocked, the SDK keeps the data in memory for
the lifetime of the loaded script.

After `init`, the host page can change collection preferences for the current
project and clear its identifiers:

```ts
import { resetIdentifiers, setTrackingEnabled } from "@repo/sdk";

setTrackingEnabled(false);
resetIdentifiers();
// After the visitor enables analytics again:
setTrackingEnabled(true);
```

The opt-out persists in `localStorage` when available. While disabled,
`track()` and `page()` return `false` without sending requests or creating
identifiers. Reset clears both IDs and leaves the collection preference in
place. The next enabled event creates fresh IDs. These controls affect future
events and local browser state. Previously stored events remain in PostgreSQL.

## Automatic page views and SPA navigation (04.3)

The first successful `init` for each project in the current document starts
one `page_view` for the current browser path. Repeating `init` for the same
project leaves that page view count unchanged. A full navigation starts a new
document. A stored opt-out skips the initial event.

In an SPA, call `page()` after a client-side navigation or pass the route
pathname explicitly from the router. Exclude the initial render from this
navigation hook when using automatic tracking.

```ts
import { page } from "@repo/sdk";

// After navigation, records /pricing as the event path.
void page("/pricing?source=nav#details");
```

An explicit route must start with `/` and represent a site path. Query strings
and fragments are removed before serialization. `page(properties)` still
uses the current browser path and includes the supplied properties.

Set `trackInitialPage: false` on the first `init` for the project to send
every page view manually. This also lets a host page set its collection
preference before sending any events when it needs to obtain consent first.

## Demo site (04.4)

Dayframe is a sample planner with home, pricing and signup pages. Copy
`apps/demo/.env.example` to `apps/demo/.env.local` and set
`NEXT_PUBLIC_DEMO_PROJECT_KEY` to a public key from a test project in the
dashboard. Keep the default `NEXT_PUBLIC_API_URL` for the local API.

With PostgreSQL and the API running, start the demo from the repository root:

```sh
pnpm --filter demo dev
```

Open `http://localhost:3003` in a fresh browser profile. Follow **View pricing**,
choose a plan, then enter a synthetic workspace name and submit the demo form.
The visit records three `page_view` events for `/`, `/pricing`, and `/signup`
with the same visitor ID. The pricing link records `pricing_click` with its
placement. Submitting the demo form records `signup` with the selected plan.
The workspace name stays in the form. Navigation and the local form also work
when the API is off or the demo key is empty.

For a production build, configure the public values in `apps/demo/.env.local`
before `pnpm build`, then run `pnpm --filter demo start`.

## Connect a project (04.5)

In the dashboard, open **Projects**, select a project and copy the snippet
under **Connect the browser SDK**. Build the SDK, serve its ESM bundle at the
path shown in the example, and paste the snippet into your website. It uses
the dashboard's configured API URL and the current public project key. After
rotating a key, copy the updated snippet into the website.

Run the SDK's Vitest suite locally with:

```sh
pnpm --filter @repo/sdk test
```

The suite covers repeated initialization, SPA paths, identifier isolation, the
30-minute session boundary, opt-out, storage failures and delivery errors. CI
runs the same suite. For browser acceptance, follow the three-page demo flow
above in a fresh profile and confirm the three `page_view` rows share a
`visitorId`. Repeat with the API unreachable and confirm the demo form and
navigation work.

## Workspace structure and tooling

- `apps/api` — NestJS API with Fastify, PostgreSQL and Prisma.
- `apps/web` — Next.js account and project workspace and system status page.
- `apps/docs` — Next.js documentation application (port 3001 in development).
- `apps/demo` — Next.js SDK demo site (port 3003).
- `packages/sdk` — browser analytics SDK workspace.
- `packages/shared` — shared contracts and types workspace.
- `packages/ui` — shared React components.
- `packages/eslint-config` and `packages/typescript-config` — shared tooling.

`pnpm dev` runs all development applications through Turborepo. `pnpm format`
formats supported project files. Use `pnpm --filter api check-env` to validate
the API environment separately.

The pre-commit hook formats staged project files and runs lint and type checks.
In VS Code, install the recommended ESLint and Prettier extensions for automatic
formatting and fixes on save. Applications and libraries use TypeScript 7, while
the shared ESLint configuration uses TypeScript 6 for the typescript-eslint
JavaScript API.
