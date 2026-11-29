# Roadmap

Phase 1 is done: designs, products, filaments, spools and print jobs, over REST and MCP. The tables are in `data-model.md`.

## Next

1. **A login on `/mcp` and the REST routes.** The app has no authentication. Give Claude, Moss and Muse one API key each, sent as `Authorization: Bearer <key>`, and record which key wrote each row. Needed before the app runs on the home server.
2. **Printer listener.** The home server listens to the X2D over local MQTT and calls `recordPrintJob` with `source: printer` and the printer's job id, so a job reported twice is stored once. A job whose spool is unclear is recorded without filament rows and flagged for an agent to ask the user.
3. **Electricity and full cost per item.** Store the printer's wattage and the kWh price as settings in the database, and add electricity and failed-print share to the cost of each job and product.
4. **Listings, orders and shipping.** Platforms with dated fee rules, listings per product and platform, orders, shipments, and margin per platform. Claude, Moss and Muse enter orders from emails and BASE.
5. **Stock, packaging and expenses.** Finished items per product, packaging supplies, other purchases, depreciation of the X2D, and a yearly export for 確定申告.

Later: competitor snapshots, spool drying and maintenance logs, and a React frontend.

## Notes

- Run the stdio MCP server with `mise exec -- bun src/main-mcp.ts` from `apps/api`. Bun 1.2.10, the version outside mise, holds every stdio reply until stdin closes.
- GitHub Actions does not start on this account, so every check runs locally.
