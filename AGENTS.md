<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Git workflow

- The `master` branch is protected. Never switch to it, modify it, commit to it, merge into it, rebase it, delete it, or push to it.
- `develop` is the integration branch for all development.
- Before starting any individual task from the sprint plan (for example, `01.1` or `01.2`), create a new dedicated branch from `develop`.
- Name task branches `feature/<task-number>-<short-description>`, for example `feature/01.1-workspace-setup`.
- Keep each task's implementation and verification on its own branch. Do not combine separate sprint tasks in one branch.
- After verifying a task, leave its changes uncommitted on its dedicated branch.
- Never create commits, merge branches, rebase branches, or push changes without the user's explicit instruction for the respective operation.
- Integrate completed task branches into `develop` only when explicitly instructed by the user.
- Start the next task from `develop`, after the previous task has been integrated if it is a dependency.
- Before editing files, check the current branch and working tree. Preserve existing user changes.
- Use fast-forward integration when possible. Keep unrelated tooling or documentation changes in a separate commit or branch when the user requests them.
- Stage only the files belonging to the authorized change. Include `AGENTS.md` updates in a commit when the user asks to include them.

## Sprint workflow

- The repository's `SPRINT_PLAN.md` is the source of truth for task scope, dependencies, completion status and acceptance criteria.
- Read the task and its sprint acceptance scenario before implementation. Keep the work within the requested task and defer later sprint features until requested.
- Mark tasks complete in the plan after implementation and verification. At the end of each sprint, run its acceptance scenario, including checks from a clean copy when specified.
- When delivering a task, briefly explain what changed, how to verify it and which checks actually passed. Report any checks that could not be run.

## Project architecture

- The MVP connects a browser analytics SDK and a demo website to a NestJS API and a Next.js dashboard. PostgreSQL stores business and event data. Keep event persistence behind a dedicated module so the storage backend can evolve independently.
- `apps/api` contains NestJS (Fastify), Swagger, Prisma and the PostgreSQL connection. `apps/web` contains the Next.js application. Follow their own `AGENTS.md` files when working within those directories.
- `apps/docs` is the documentation app. `packages/sdk` is the browser SDK, `packages/shared` holds shared contracts and types, and `packages/ui` contains reusable React components.
- Use the shared TypeScript and ESLint configurations from `packages/typescript-config` and `packages/eslint-config`. Applications use TypeScript 7, while the ESLint integration uses TypeScript 6 for its JavaScript API.
- Use the versions declared in workspace manifests and the lockfile. Resolve framework behavior against the installed version and use the existing package manager (`pnpm`). When dependencies change, update the affected manifest and `pnpm-lock.yaml` together.

## Local development and verification

- Follow `README.md` for the supported startup, build and test commands. Use the root workspace scripts for repository-wide checks and `pnpm --filter <workspace> <script>` for scoped work.
- The default development ports are web 3000, docs 3001, API 3002 and PostgreSQL 5432. Check for existing processes before starting new servers. Preserve user-started services and restore the database after outage tests.
- Keep `.env.example` files aligned with the validated configuration. Preserve existing local environment files and never commit real credentials or other secrets.
- Use `pnpm format:check`, `pnpm lint`, `pnpm check-types` and `pnpm build` as applicable. Run affected functional tests, including a regression test when fixing a reproducible defect. Use `pnpm test healthy`, `pnpm test degraded` and `pnpm test unavailable` with the services in the corresponding states when readiness behavior changes.
- The existing GitHub Actions workflow (`.github/workflows/ci.yml`) installs frozen dependencies, builds the workspace and runs readiness tests. Keep it aligned with changes to the supported local workflow, giving local and CI checks the same expectations.
- Keep generated client and build output out of source control. Preserve the framework-managed sections in agent instruction files and the installed third-party Prisma skills.

## Analytics data boundaries

- Use synthetic data for demonstrations. Event paths exclude query strings and fragments, timestamps are UTC, and browser identifiers are random and scoped to a project.
- Event payloads must exclude passwords, email addresses and payment details. A public project key authorizes event ingestion only. It cannot grant access to analytics data or serve as evidence of a payment.
- Enforce account, organization and project access on the API. Preserve these boundaries when adding shared contracts, SDK behavior, storage and dashboard features.
