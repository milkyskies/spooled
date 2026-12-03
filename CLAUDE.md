# spooled

Effect-TS API on Effect 4. `effect/http-api` for HTTP, `drizzle-orm/effect-postgres` over `@effect/sql-pg` for Postgres, `effect/ai` for the MCP server. Clean-architecture split: `domain/` → `application/use-case/` → `infrastructure/` → `presentation/{http,mcp}`.

Rules load from `.claude/rules/`, which `milky-kit:new` populated with symlinks into `~/.claude/kit/`. See the kit's README for the full set.

## Project-specific

<!-- Project-owned. milky-kit's upgrade skill never touches this section. -->

Spooled records the 3D print business: designs and products, filament spools, print jobs, stock, marketplace listings, orders, shipping and costs. Every write goes through a use case, so the REST API and the MCP tools at `/mcp` stay the only ways in. Claude and the persistent assistants Moss and Muse write rows through the MCP tools; the app has no email or marketplace parsers of its own.

Postgres runs in Docker from `docker-compose.yml`: `mise run db:up` starts it and `mise run db:migrate` applies the migrations. `mise run check` runs the database tests every time: without TEST_DATABASE_URL it creates `spooled_<worktree directory>_test` in that Postgres, one per worktree because the tests empty it, and `mise run worktree:cleanup` drops it. With Postgres stopped the check fails and says to run `mise run db:up`. The app runs on a home server on the same network as the X2D printer.

Work on the app, and the status of each feature, is in GitHub Issues. How a feature should work is in its file in `docs/specs/`, which the issue links. Tasks about printing, designs and the business are in spooled itself. No issue is built before the owner approves it.
