# Frontend

`apps/web`: a React app from the milky-kit `react-spa` template with `ui=shadcn` (Base UI), `mobile=none`, `auth=none`. One user, the owner, mostly on a desktop browser; it must also work on a phone and install as a PWA.

## Access
- The API needs a bearer key. On first load the app asks for one (made with `key:create web`) and keeps it in `localStorage`. A 401 clears it and asks again.
- The TypeScript client is generated from the API's OpenAPI file, never hand-written.

## Look
- Reference style: a kitchen ticket rail for the queue, and a workshop filament shelf for spools. Plain, dense, readable at a glance from across the desk.
- No eyebrow labels over titles, no dot-in-pill chips, no gradient hero, no stock dashboard cards.
- Filament colours come from the API's `colourHex`, so a spool on screen is the colour of the real spool.
- Desktop first: panels side by side on a wide screen, stacked on a narrow one. Touch targets at least 44 px, safe areas respected.

## Screens
1. **Now + Queue** (one page on desktop). Left: the live printer card (state, plate, progress, time left, layer), next up, late entries, orders to ship today (paid orders by `shipBy`). Right: the queue as tickets on a rail, in `ListQueue` order, each showing plate, purpose, due date, estimated finish and late in red. Drag to reorder (writes `priority`), buttons to cancel or mark done. Refreshes the printer card every few seconds.
2. **Day strip.** The next 48 hours as one bar: queue entries as blocks by estimated time, due dates as pins.
3. **Shelf.** Spools in their colours with grams left, which slot each sits in, slots in `asked` state with their candidates to pick from. Spools are grouped by material: PLA, PETG, TPU and PLA support first, other materials alphabetically, then Other and Unknown. A spool card shows the filament's speckle colour as flecks, its slicer preset and its notes. Filaments are edited through MCP or the API, so the page has no filament form.
4. **Money.** Margin per product and per platform, the yearly report with its CSV download, and the year's expenses by category as money paid. Expenses are read only. A line under the all-time cash total and one under the year report give the filament cost and number of own prints, with a sentence saying the totals already count that filament as a purchase. Without own prints the line reads "No own prints yet".
5. **Tools.** What the workshop holds, in three sections: equipment (name, note), tools (name, place, note) and supplies (name, place, note, level). Supplies marked out or low also stand at the top as a shopping list, out first; with nothing to buy the list is absent. One tap on Have, Low or Out sets a supply's level at once, and a failed change goes back and says so. Adding, renaming and deleting happen through MCP, so the page has no forms.
