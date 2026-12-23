# Turborepo starter

This Turborepo starter is maintained by the Turborepo core team.

## Using this example

Run the following command:

```sh
npx create-turbo@latest
```

## What's inside?

This Turborepo includes the following packages/apps:

### Apps and Packages

- `api`: NestJS API using Fastify, PostgreSQL and Prisma
- `docs`: a [Next.js](https://nextjs.org/) app
- `web`: another [Next.js](https://nextjs.org/) app
- `@repo/sdk`: workspace for the browser analytics SDK (implementation planned)
- `@repo/shared`: workspace for shared contracts and types (implementation planned)
- `@repo/ui`: a stub React component library shared by both `web` and `docs` applications
- `@repo/eslint-config`: `eslint` configurations (includes `@next/eslint-plugin-next` and `eslint-config-prettier`)
- `@repo/typescript-config`: `tsconfig.json`s used throughout the monorepo

Each package/app is 100% [TypeScript](https://www.typescriptlang.org/).

### Utilities

This Turborepo has some additional tools already setup for you:

- [TypeScript](https://www.typescriptlang.org/) for static type checking
- [ESLint](https://eslint.org/) for code linting
- [Prettier](https://prettier.io) for code formatting

### Local development tooling

Run `pnpm install` from the repository root to install dependencies and enable
the Husky Git hooks. In VS Code, install the recommended ESLint and Prettier
extensions. Saving JavaScript and TypeScript files applies ESLint fixes and
Prettier formatting.

- `pnpm format` formats supported files throughout the repository.
- `pnpm format:check` checks the formatting without editing files.
- `pnpm lint` checks ESLint rules across the workspace.
- `pnpm check-types` runs TypeScript checks across the workspace.
- The pre-commit hook formats and fixes staged files using lint-staged, then
  runs the workspace lint and type checks. A failed check blocks the commit.

The TypeScript compiler used by the applications and libraries is version 7.
The shared ESLint configuration uses TypeScript 6 locally because the installed
typescript-eslint release requires the TypeScript 6 JavaScript API.

### Environment configuration

Copy `apps/web/.env.example` to `apps/web/.env.local` and
`apps/api/.env.example` to `apps/api/.env` to customize local settings. The web
application validates `NEXT_PUBLIC_API_URL` in its Next.js configuration and
defaults to `http://localhost:3002`.

The API configuration validates `API_PORT` and `DATABASE_URL` during startup.
Run `pnpm --filter api check-env` to validate its local environment.

### PostgreSQL and Prisma

Install and start Docker Desktop (or Docker Engine with Compose). From the repository root, run:

```sh
docker compose up -d --wait postgres
pnpm --filter api db:migrate:deploy
pnpm --filter api db:generate
pnpm --filter api db:check
```

Before running these commands, copy `apps/api/.env.example` to `apps/api/.env`.
The Compose service uses the example local database credentials and stores data
in a named volume. Its port is published on localhost only.

The initial migration initializes the PostgreSQL schema and starts the migration
history. Application models will be added in sprint 02. The Prisma schema and
SQL migrations live in `apps/api/prisma`; generated client files are local build
artifacts.

When changing the schema locally, run `pnpm --filter api db:migrate:dev --name <name>`
and `pnpm --filter api db:generate`. Review the SQL migration before committing it.
Use `pnpm --filter api db:migrate:deploy` to apply committed migrations to other
environments and `pnpm --filter api db:migrate:status` to inspect their status.

Stop the database with `docker compose down`. The named volume preserves its
data across container restarts and recreation.

### API and health check

With PostgreSQL running and the migrations applied, start the API from the
repository root:

```sh
pnpm --filter api dev
```

The API listens on port 3002 by default. Open `http://localhost:3002/docs` for
Swagger UI or `http://localhost:3002/docs-json` for the OpenAPI document.
`GET http://localhost:3002/health` executes a database query on every request.
It returns HTTP 200 with `{"status":"ok","database":"up"}` when PostgreSQL is
reachable and HTTP 503 with `{"status":"error","database":"down"}` otherwise.

To verify recovery while the API is running, stop the database with
`docker compose stop postgres`, request `/health`, restart it with
`docker compose up -d --wait postgres`, and request `/health` again.

For a compiled API, run `pnpm --filter api build` followed by
`pnpm --filter api start`.

### Build

To build all apps and packages, run the following command:

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed (recommended):

```sh
cd my-turborepo
turbo build
```

Without global `turbo`, use your package manager:

```sh
cd my-turborepo
npx turbo build
pnpm exec turbo build
pnpm exec turbo build
```

You can build a specific package by using a [filter](https://turborepo.dev/docs/crafting-your-repository/running-tasks#using-filters):

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed:

```sh
turbo build --filter=docs
```

Without global `turbo`:

```sh
npx turbo build --filter=docs
pnpm exec turbo build --filter=docs
pnpm exec turbo build --filter=docs
```

### Develop

To develop all apps and packages, run the following command:

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed (recommended):

```sh
cd my-turborepo
turbo dev
```

Without global `turbo`, use your package manager:

```sh
cd my-turborepo
npx turbo dev
pnpm exec turbo dev
pnpm exec turbo dev
```

You can develop a specific package by using a [filter](https://turborepo.dev/docs/crafting-your-repository/running-tasks#using-filters):

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed:

```sh
turbo dev --filter=web
```

Without global `turbo`:

```sh
npx turbo dev --filter=web
pnpm exec turbo dev --filter=web
pnpm exec turbo dev --filter=web
```

### Remote Caching

> [!TIP]
> Vercel Remote Cache is free for all plans. Get started today at [vercel.com](https://vercel.com/signup?utm_source=remote-cache-sdk&utm_campaign=free_remote_cache).

Turborepo can use a technique known as [Remote Caching](https://turborepo.dev/docs/core-concepts/remote-caching) to share cache artifacts across machines, enabling you to share build caches with your team and CI/CD pipelines.

By default, Turborepo will cache locally. To enable Remote Caching you will need an account with Vercel. If you don't have an account you can [create one](https://vercel.com/signup?utm_source=turborepo-examples), then enter the following commands:

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed (recommended):

```sh
cd my-turborepo
turbo login
```

Without global `turbo`, use your package manager:

```sh
cd my-turborepo
npx turbo login
pnpm exec turbo login
pnpm exec turbo login
```

This will authenticate the Turborepo CLI with your [Vercel account](https://vercel.com/docs/concepts/personal-accounts/overview).

Next, you can link your Turborepo to your Remote Cache by running the following command from the root of your Turborepo:

With [global `turbo`](https://turborepo.dev/docs/getting-started/installation#global-installation) installed:

```sh
turbo link
```

Without global `turbo`:

```sh
npx turbo link
pnpm exec turbo link
pnpm exec turbo link
```

## Useful Links

Learn more about the power of Turborepo:

- [Tasks](https://turborepo.dev/docs/crafting-your-repository/running-tasks)
- [Caching](https://turborepo.dev/docs/crafting-your-repository/caching)
- [Remote Caching](https://turborepo.dev/docs/core-concepts/remote-caching)
- [Filtering](https://turborepo.dev/docs/crafting-your-repository/running-tasks#using-filters)
- [Configuration Options](https://turborepo.dev/docs/reference/configuration)
- [CLI Usage](https://turborepo.dev/docs/reference/command-line-reference)
