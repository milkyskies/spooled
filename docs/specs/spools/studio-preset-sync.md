# Studio preset sync

spooled builds a Bambu Studio filament preset for every studio filament it lists, and the Studio driver on the Mac imports them. Until now the owner pressed "Sync presets to Studio" on the Shelf screen after each change, and a forgotten press left Studio printing an old temperature.

With this feature spooled keeps Studio's presets equal to its studio filaments by itself. When the owner raises the nozzle temperature of black ELEGOO PETG in spooled, the Shelf screen shows "Out of date: ELEGOO 高速 PETG ブラック @BBL X2D 0.4 nozzle changed · syncing…", and a few seconds later "Studio presets: in sync · checked 14:05".

**Status.** decided by the owner on 2026-12-03 · **Owns.** when spooled imports presets on its own and the status line on the Shelf screen · **Needs.** the Studio driver · **Size.** medium

## Decision

Decided by the owner on 2026-12-03:

1. spooled syncs on its own when a studio filament is created or changed, its limits included, every hour, and when the Studio driver answers again after it could not be reached.
2. Before an import, spooled compares the presets it would build with the presets in Studio's user folder, which the driver reads. spooled imports only when they differ, and names each preset and setting that differs.
3. A sync that meets a busy Studio records why and tries again on the next trigger. Busy means another driver command running, a dialog open in Studio, a print start's Send dialog open, Studio closed, or the Mac asleep or out of reach. Only one sync runs at a time, and never during another driver command.
4. Deleting stays manual. The sync only adds and updates presets. The left-over list and its Remove buttons stay as they were.
5. The Shelf screen shows one status line, the left-over count with its Remove buttons, and a "Sync now" button that imports at once.
6. An assistant reads the sync's status through spooled's API and its MCP tools: the last check, the last import, what differed, and the last failure.

## Behaviour

1. The owner changes a studio filament in spooled, or an assistant does.
2. spooled builds the presets and asks the driver to compare them with Studio's user folder. Reading the folder needs no click in Studio.
3. When Studio matches, the Shelf screen says "Studio presets: in sync · checked 14:05", and nothing is imported.
4. When a preset differs, the screen says "Out of date: <preset> changed · syncing…" while the driver imports the file, then "in sync" once the driver has read the folder back.
5. When Studio is busy, the screen says what is in the way, such as "Mac asleep, will sync when it wakes". The next trigger tries again.

## Edge cases

| Situation | What happens |
|---|---|
| Studio holds a preset spooled no longer lists | The sync leaves it, and the Shelf screen counts it as left over |
| Several filaments change in a row | One sync covers them all |
| The owner presses Sync now while a sync imports | The button waits like any other Studio job |
| The Mac wakes between two hourly checks | The driver answering again starts a sync within a minute |
| Studio rewrote a value in its own way, such as 215 for 215.0 | Counted as equal, by the same rule the driver checks an import with |
| The MCP server runs alone on stdio | It runs no sync, and its status tool answers null |

## Errors

| What fails | What the owner sees | Tried again |
|---|---|---|
| The Mac is asleep or the driver is off | "Mac asleep, will sync when it wakes" | When the driver answers again |
| A dialog is open in Studio, or another command runs | The driver's message, "will sync on the next try" | On the next trigger |
| A studio filament has no limits, or a setting is outside them | The reason and the fix | When the filament changes |
| The import does not confirm | The driver's message and fix | On the next trigger |

## Not in this feature

- Deleting presets on its own.
- Keeping the status across a restart of spooled. The check at start fills it again.

## How we know it works

- Tests with a fake driver: each trigger starts a sync, a matching Studio imports nothing, one changed setting imports and names the preset and setting, a busy Studio is tried again on the next trigger, and the Shelf screen shows each state of the line.
- Not yet checked on the real Mac: the compare of the seven presets fab imported, and a sync after the Mac wakes.
