# Not enough filament for a print

A print that runs out of filament halfway wastes the hours already printed and leaves a part on the plate that has to be scraped off. Bambuddy checks before a queued print starts. For each filament the file needs, it compares the grams the slicer says against the grams left on the spool assigned to the slot, and it refuses or warns when a slot falls short. Bambuddy's changelog records that the check was first built into one dialog only, and a doomed job was started from a second path. A job needing 20.5 grams was sent onto a spool holding 9. Its fix put the check in one place that every path uses.

With this feature, spooled checks each slot against what the plate needs. Example: the hook plate needs 32 grams of black PETG, slot 2 holds a spool with 18 grams recorded, so spooled says "slot 2, black PETG: 18 grams left, 32 needed" on the run and on the Now page.

spooled today checks the plate only: one spool of each filament that is not empty must hold at least the plate's grams. It does not look at the slot the filament sits in, and it does not check when a print starts from Studio. A slot with no spool known to spooled is not noticed until the finished print has no spool to charge.

**Status.** built, not tried on the real X2D · **Owns.** the check of slot, spool and grams before and at the start of a print · **Needs.** the printer connection · **Size.** medium

## Decision

Proposal: spooled compares each filament of the plate with the spool in the slot the filament will come from, in two moments.

- **On the run in the queue.** The queue entry shows a Slots line next to its other readiness checks. It uses the slots as they are now and changes whenever a spool is swapped.
- **When a print starts, from Studio or the printer's screen.** spooled matches the printing plate's name to a plate it knows, reads which slot each filament is mapped to from the printer's report, and shows any shortfall on the Now page. A phone alert for it belongs to [phone alerts](../eyes/phone-alerts.md).

The check only warns. spooled cannot stop a print started in Studio, and it never pauses or cancels by itself. Pausing is [pause, resume and stop](../control/pause-resume-stop.md), and only on the owner's tap.

Grams on the spool are the owner's record: the grams bought minus the grams charged by recorded prints. The printer's own remaining percentage is not used, as it is only available for Bambu's tagged spools.

## Behaviour

1. A run in the queue shows each filament of its plate with the slot, the spool in it and the grams left against the grams needed.
2. A slot short of grams, or with no spool known to spooled, turns its line red and names the slot.
3. The Slots lines only warn. They do not count toward the run's ready-to-start mark, because the owner can always print anyway and a warning must not hide a run.
4. When a print starts outside the queue, the Now page shows the same lines for the printing plate.
5. A spool swapped during the print updates the lines, and the print's charge at the end uses the slot's spool at that time, as today.

## Edge cases

| Situation | What happens |
|---|---|
| The spool holds less than the plate needs | Warned, with both numbers. The print is not stopped |
| The slot has no spool known to spooled | Warned: the slot holds something spooled does not know, so no grams can be charged. The owner assigns a spool, as today |
| The slot reports empty | Warned as empty. Wait for the slot to release its spool as in [wait before a slot loses its spool](slot-release-wait.md) before treating it as empty |
| The slot waits for the owner to say which spool it holds | Warned that the choice is pending, with the candidate spools |
| The plate was never recorded in spooled, such as a Studio-only print | No estimate exists. The Now page says "grams unknown" and the check does not run. The finished file cannot be read either, because Studio stores prints in internal memory that nothing outside can read |
| The printer's report names no slot for a filament | The check falls back to the plate rule that exists today: any spool of that filament with enough grams |
| Two slots hold the same filament | Each filament is checked against the slot the report maps it to. Without a mapping, the fallback above applies |
| Filament backup is on | A slot's shortfall is excused when same filament spools can take over. That rule belongs to [filament backup](filament-backup.md) |
| The printer is offline | The last known slots are used and the lines say when they were last seen. A warning from stale data says so |
| spooled restarts during a print | Nothing is stored for the check. It is worked out again from the next report |
| The owner swaps a spool by hand during the print | The lines follow the slot's new spool. The charge at the end follows it too |
| Left and right nozzle | A slot feeds one nozzle. Nothing changes in the grams, and the line names the nozzle only when spooled knows it. Which nozzle a slot feeds is not checked on our X2D |
| Estimates that leave out purge and flush | The slicer's grams may undercount. Not checked for our plates. The owner decides about a margin |
| A very light print | Grams under a tenth of a gram are ignored, as spooled does when charging |
| Two phones or an assistant read the check at once | It is read-only and derived, so all show the same lines |
| The owner empties the spool in spooled during a print | The spool's status changes. The lines show it as empty |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The report cannot be read | Slots unknown, the check did not run | The previous lines, marked stale |
| The plate's grams cannot be read | Grams unknown for this plate | Nothing |
| The check fails to compute | The Slots line says unknown. The run is not blocked | Nothing |

An unknown never counts as passing. The line says unknown, and the owner may print anyway.

## Alternatives

- **Block the start.** spooled cannot block Studio, and a block on the queue alone invites printing from Studio to skip it.
- **Check only the plate, as today.** It misses the slot that is nearly empty while another spool of the same filament is full.
- **Read the printer's remaining percentage.** Only Bambu's tagged spools carry it, and Bambuddy found it unreliable enough to prefer its own weight.
- **Stop a print that falls short, by itself.** A stop is destructive. Nothing here acts on the printer.

## Consequences

- The owner finds out before the print, when a swap costs a minute.
- The check is as good as the recorded grams. A spool never weighed after purchase is trusted as recorded.
- Warnings from Studio prints depend on the plate's name matching a known plate.

## Not in this feature

- Warning about a wrong material: [wrong material warning](wrong-material-warning.md).
- Stopping a print: [pause, resume and stop](../control/pause-resume-stop.md).
- Reading remaining grams from the printer.
- Predicting when to buy more: [reorder forecast](reorder-forecast.md).

## How we know it works

- A plate needing 32 grams on a slot holding 18 shows the shortfall, and 40 grams does not.
- A slot with no spool is named.
- A Studio start of a known plate shows the lines without a queue entry.
- A swapped spool changes the line without a refresh.
- On the real X2D: start the hook plate from Studio with a nearly empty recorded spool and read the Now page.

## As built

- The lines are on each queue entry and on the live printer status as `slotLines`, and show as Filament may run out on the queue card and the printer card. Lines that are fine show nothing.
- A queued plate is compared with the slot that holds each filament with the most grams. A running print is compared with the trays the printer reported as used.
- No margin is added to the plate's grams.
- The alert "A print starts on a spool that holds less than the plate needs" is off by default. It is raised once, when the running print is stored for the first time, with the tray mapping known then.
- Not built: the stale-data wording when the printer is offline.

## Open

- Which slot a filament maps to is read from the report. Not seen on our X2D during a Studio start.
- Should a margin be added to the plate's grams? The owner decides. The build uses none.
- Should the Slots line count toward ready-to-start, or only show? The build only shows.

## Sources

- Bambuddy: backend/app/services/filament_deficit.py, CHANGELOG.md (issues 720, 1496, 1762, 2779)
- spooled: apps/api/src/domain/services/plate-readiness.ts, apps/api/src/domain/services/attribute-print.ts, apps/api/src/application/use-case/start-queued-plate.ts, apps/api/src/application/use-case/follow-printer.ts, docs/data-model-phase-2.md (parts G and N)
