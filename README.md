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
The API validates `API_PORT` and `DATABASE_URL` during startup. The web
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

| Address                         | Purpose                               |
| ------------------------------- | ------------------------------------- |
| http://localhost:3000           | Web system status page                |
| http://localhost:3002/health    | API readiness and database connection |
| http://localhost:3002/docs      | Swagger UI                            |
| http://localhost:3002/docs-json | OpenAPI document                      |
| localhost:5432                  | PostgreSQL                            |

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
PostgreSQL, applies migrations and runs account persistence and health recovery tests.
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
membership in one transaction. Password hashing and the public authentication
endpoints are implemented in the following authentication task. Sessions store
token hashes and expiry timestamps. Projects belong to an organization and have
a unique public ingestion key.

With PostgreSQL running and migrations applied, verify the account models and
the registration transaction using synthetic records:

```sh
pnpm --filter api build
pnpm --filter api test:accounts
```

The test checks duplicate registrations, membership uniqueness, projects and
sessions, then deletes the records it created.

Stop the local servers with Ctrl+C and stop the database with
`docker compose down`. The named volume preserves PostgreSQL data between runs.

## Workspace structure and tooling

- `apps/api` — NestJS API with Fastify, PostgreSQL and Prisma.
- `apps/web` — Next.js application and status page.
- `apps/docs` — Next.js documentation application (port 3001 in development).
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
