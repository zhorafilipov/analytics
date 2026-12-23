<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Web application

- This is the Next.js App Router dashboard for SaaS Analytics. Follow the repository-level Git workflow and sprint plan.
- Keep routing and layouts in `app/`. Use Server Components for server-side data access and Client Components for browser state and interactivity. Follow the installed Next.js documentation when changing rendering, routing, caching or environment behavior.
- The API base URL comes from `NEXT_PUBLIC_API_URL`, validated in `next.config.js`. Its default is `http://localhost:3002`. Keep the example environment file aligned with configuration. Only public values may be exposed to browser code.
- The system status page uses `GET /health` on every request without caching. Preserve the distinction between an operational API, an unavailable database and an unavailable API response. The Check again button refreshes the current route.
- Reuse existing shared UI components and contracts when appropriate. Keep pages accessible and responsive, with explicit loading, empty and error states where applicable.
- Treat API responses as untrusted input. Keep authentication, authorization and data isolation enforced by the API, including when adding forms and dashboards.

## Web verification

- Run `pnpm --filter web dev` from the repository root and use `http://localhost:3000` for local verification. The API normally runs on port 3002.
- Run `pnpm --filter web lint`, `pnpm --filter web check-types` and `pnpm --filter web build` for affected web changes. Run the root smoke tests when modifying the status page or its API contract.
- Verify changed user flows in a browser, including failure and recovery states where applicable. Keep the README and CI workflow consistent with any changed startup or test commands.
