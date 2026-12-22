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
- Integrate completed task branches into `develop` after verification.
- Start the next task from `develop`, after the previous task has been integrated if it is a dependency.
- Before editing files, check the current branch and working tree. Preserve existing user changes.
