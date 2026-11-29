# Roadmap

Built: phase 1 (`data-model.md`), every part of phase 2 (`data-model-phase-2.md`, A to H), and the frontend's four screens (`frontend.md`).

## Before the app runs on the home server

1. Run `mise install` (Bun is pinned to 1.4.5) and `pnpm --filter @spooled/api db:migrate`.
2. Make one key per client with `pnpm --filter @spooled/api key:create <name>`: `moss`, `muse`, `claude`, `web`.
3. Set `PRINTER_HOST`, `PRINTER_SERIAL` and `PRINTER_ACCESS_CODE`, typing the access code by hand.
4. Build `apps/web`; the API serves `apps/web/dist` at `/`.

## Checks that need the real X2D

- The MQTT report format, tray-to-slot mapping, cancel codes and the plate name reported during `PREPARE`.
- Whether `subtask_name` equals the plate name in `plates.toml`.
- Where the printer keeps the `.3mf` and whether FTPS needs Developer Mode.
- Tray fields for non-Bambu spools, clear filament, support and TPU types.
- The printer card's printing, progress and layer states, and touch dragging on a phone.

## Later

- Starting the next queue entry on the printer from the app.
- A camera still on the printer card.
- An agent feed, which needs rows to store which key wrote them.
- Alternative plates for one product.
- Competitor snapshots, spool drying and maintenance logs.

## Notes

- Run the stdio MCP server with `mise exec -- bun src/main-mcp.ts` from `apps/api`.
- GitHub Actions does not start on this account, so every check runs locally.
