# Agent Instructions (OpenCode compatibility)

Claude Code reads `CLAUDE.md` and `.claude/rules/*.md` natively. This file exists so OpenCode (and other agent tools) can find them too.

## External file loading

When you see a file reference like `@.claude/rules/general.md`, use your Read tool to load it. Lazy — load based on what the current task actually needs, not preemptively. Loaded content is mandatory instruction.

Always-loaded rules are declared in `opencode.json` (`instructions` field). The rules below are topical — load them when relevant.

## Rules library

- `@.claude/rules/blank-lines.md` — blank lines between the phases of a function
- `@.claude/rules/cards.md` — how an agent asks the user a decision
- `@.claude/rules/ci.md` — CI conventions
- `@.claude/rules/comments.md` — when to write a comment (default: no)
- `@.claude/rules/config-and-env.md` — configuration and environment variables
- `@.claude/rules/design-docs.md` — how design docs are written and kept
- `@.claude/rules/effect-api-consumption.md` — consuming an `effect/http-api` service from React
- `@.claude/rules/effect-http.md` — `effect/http-api` HttpApi adapter
- `@.claude/rules/effect-mcp.md` — `effect/ai` McpServer adapter
- `@.claude/rules/effect-sql.md` — Drizzle over `@effect/sql-pg`
- `@.claude/rules/effect.md` — Effect-TS paradigm and clean architecture
- `@.claude/rules/frontend-implementation.md` — React components, styling, routing and data fetching
- `@.claude/rules/frontend-structure.md` — web app directory layout and dependency direction
- `@.claude/rules/general.md` — general practices (libraries, formatting, commits)
- `@.claude/rules/issues.md` — GitHub Issues and stage labels
- `@.claude/rules/models.md` — domain models
- `@.claude/rules/phone-pwa.md` — phone use and installing as a PWA
- `@.claude/rules/pnpm-security.md` — pnpm supply-chain security
- `@.claude/rules/pnpm.md` — pnpm workspace
- `@.claude/rules/postgres.md` — Postgres with Effect
- `@.claude/rules/release-please.md` — tagged releases with release-please
- `@.claude/rules/security.md` — supply-chain security
- `@.claude/rules/talking-about-design.md` — how to talk about design with the user
- `@.claude/rules/testing.md` — testing
- `@.claude/rules/ts-style.md` — TypeScript conventions
- `@.claude/rules/ui-components.md` — shadcn/ui on Base UI
- `@.claude/rules/workflow.md` — agent task workflow
- `@.claude/rules/working-habits.md` — habits learned from mistakes
- `@.claude/rules/worktrees.md` — git worktree workflow
