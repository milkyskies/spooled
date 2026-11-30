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

- Designs hang on a shop pegboard: a picture sits on the board with a paper tag under it, and a design without a picture shows the bare board with a dashed outline that reads "No picture yet".

## Screens
1. **Now + Queue** (one page on desktop). Left: the live printer card (state, plate, progress, time left, layer), next up, late entries, orders to ship today (paid orders by `shipBy`). Right: the queue as tickets on a rail, in `ListQueue` order, each showing plate, purpose, due date, estimated finish and late in red. Drag to reorder (writes `priority`), buttons to cancel or mark done. Refreshes the printer card every few seconds.
2. **Day strip.** The next 48 hours as one bar: queue entries as blocks by estimated time, due dates as pins.
3. **Shelf.** Spools in their colours with grams left, which slot each sits in, slots in `asked` state with their candidates to pick from. Spools are grouped by material: PLA, PETG, TPU and PLA support first, other materials alphabetically, then Other and Unknown. A spool card shows the filament's speckle colour as flecks, its slicer preset and its notes. Filaments are edited through MCP or the API, so the page has no filament form.
4. **Designs** (`/designs`). One tag per design: picture, name, status, first open task with the number of open tasks, estimate and spent, and for a design with active products also price and stock. Work in progress comes first (drafting, modelled, printed, then ideas, then selling; a design with an open task before the others of its status), and retired designs sit in their own section at the end. The estimate is per item for a design with active products, and one run of every plate otherwise. An unknown cost reads "Unknown" with the reason: no plates yet, no grams yet, or which filament was never bought.
   **One design** (`/designs/:slug`). Left: picture, status, tasks and notes. Right: plates with their filaments in the colours of the real filament, products with a breakdown per listing, and the printing spend by purpose. Shipping is not included in what is left, and the page says so. A design without products has no product part. Status changes with one tap, tasks are ticked, added and edited as on the Tasks screen, and the picture is added, replaced or removed. Everything else is written through MCP. The browser shrinks a large photo to 1600 px before the upload. Pictures need the bearer key, so the app fetches them as blobs and releases each object URL.
5. **Tasks** (`/tasks`). Every open task as one paper ticket per design, tasks of no design last, with a switch between mine, agents' and all that opens on mine. One tap ticks a task. The ticked task stays in its place, struck through, with Undo, until the owner leaves the screen. A tick shows at once, and a refused tick goes back with a message under its row. Ticks are sent one at a time in the order of the taps. A task is added with its design and who does it. Editing changes those and the text, and moves the task up or down. Finished tasks open from a button under the list, newest first, with Reopen. Deleting happens through MCP.
6. **Money.** Margin per product and per platform, the yearly report with its CSV download, and the year's expenses by category as money paid. Expenses are read only. A line under the all-time cash total and one under the year report give the filament cost and number of own prints, with a sentence saying the totals already count that filament as a purchase. Without own prints the line reads "No own prints yet".
7. **Tools.** What the workshop holds, in three sections: equipment (name, note), tools (name, place, note) and supplies (name, place, note, level). Supplies marked out or low also stand at the top as a shopping list, out first; with nothing to buy the list is absent. One tap on Have, Low or Out sets a supply's level at once, and a failed change goes back and says so. Adding, renaming and deleting happen through MCP, so the page has no forms.
