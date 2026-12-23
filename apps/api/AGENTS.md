# API workspace

- Follow the repository-level Git workflow, sprint plan and analytics data boundaries.
- This workspace uses NestJS with the Fastify adapter, Swagger, Prisma and PostgreSQL. Reuse the existing bootstrap (`src/main.ts`), root module (`src/app.module.ts`), validated environment configuration (`src/config.ts`) and Prisma client (`src/db.ts`).
- Organize new functionality into NestJS modules, controllers and services as needed. Keep HTTP handling and persistence logic focused on their responsibilities, preserving NestJS and Fastify compatibility.
- Document added or changed routes, request contracts and response statuses using Swagger decorators. Keep shared API contracts in `packages/shared` when they are used by other workspaces.
- `GET /health` checks PostgreSQL via a real query. Preserve its HTTP 200 response when the database is available and HTTP 503 when it is unavailable, including recovery without restarting the API.
- Use the installed Prisma 7 skills in `.agents/skills/` for Prisma-specific tasks. Read the applicable `SKILL.md` and referenced documentation, and check package versions before changing Prisma configuration, queries or migrations.

## Database and migrations

- The Prisma schema is `prisma/schema.prisma`, configuration is `prisma.config.ts`, and migrations are stored in `prisma/migrations/`. The generated client lives in `src/generated/prisma/` and is a build artifact.
- For a schema change, create a named migration with `pnpm --filter api db:migrate:dev --name <name>`, review the generated SQL, and regenerate the Prisma client. Preserve previously applied migration history. Use `db:migrate:deploy` to apply committed migrations.
- Use transactions for operations that must succeed together, such as registration and creation of a personal organization with its OWNER membership. Enforce data access using the authenticated user's organization or project membership.
- Use the Compose PostgreSQL service and validated `DATABASE_URL` for local development. Keep credentials in the local environment, query parameters bound safely and error responses free of connection details. Preserve persistent data and obtain explicit authorization before resetting the database or removing its volume.

## API verification

- Use `pnpm --filter api check-env` and `pnpm --filter api db:check` to verify local configuration and database connectivity. Start the API with `pnpm --filter api dev`.
- Run `pnpm --filter api lint`, `pnpm --filter api check-types` and `pnpm --filter api build` for affected API changes. Apply and verify new migrations against the local development database.
- Test changed endpoint behavior, including validation, authentication, authorization, duplicate requests or failure handling where relevant. Check the Swagger UI at `http://localhost:3002/docs` and run affected root smoke tests for readiness changes.
