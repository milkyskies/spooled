# Charge two spools in one print

A print can use more than one spool of the same filament. The AMS can switch to a backup spool when the first one runs out. The owner can also pause, pull a spool out and put another one in by hand. Charging the whole print to the spool that was in the slot at the end is wrong in both cases.

With this feature, spooled remembers which spool fed the print from which layer, and charges each spool its own share. A 60 gram hook plate that starts on a spool with 20 grams left and finishes on its backup shows 20 grams on the first spool and 40 on the second.

Today spooled reads the slot-to-spool choice when the print ends and charges every gram to it. It does not read which slot the printer is feeding from, and it keeps no log of changes during a print.

**Status.** one part built, see [As built](#as-built); the log of spool changes within a print is not built · **Owns.** the log of spool changes within a print, and the split of grams between spools · **Needs.** the printer connection, [save a print when it starts](save-print-at-start.md) · **Size.** medium

## As built

- Each filament of a plate is charged to its own start slot's spool, from the grams the sliced file lists for it, and a stopped print is charged the feed of each filament up to the layer it reached ([grams by layer](grams-by-layer.md)).
- When the printer's copy of the file cannot be read, which is usual because Studio sends to the printer's own memory, the copy [kept for the plate](stored-sliced-file.md) is read instead, in the same way. The copy used is the newest one the plate had when the print started, the same copy the print is linked to, so a re-slice uploaded during or after the print changes nothing. The kept copy is charged only when it is shown to be the file that ran: it lists as many filaments as the printer used trays, and each filament's material and colour equals what its tray reported. Otherwise the plate's grams are routed by filament key as for an unreadable file, with the reason in the review note. Grams charged from a kept copy carry a remark that says so. A stopped print uses it only when its layer count equals the printer's. With no kept copy, the plate's grams as they were when the print started are split by hand as before.
- The charges of one print never add up to more than the file's grams.
- Not built: the log of slot and spool changes within a print, and the split of one filament between two spools. Both need the printer's report of the slot feeding each nozzle, which nobody has seen on our X2D.
- Tested on a hand-written G-code in Bambu's comment format, because no sliced multi-filament file was available. Not tried on a real kept file.

## Decision

Proposal: keep a short log inside the running print record. One entry for each change of the slot feeding a nozzle, and one for each time the owner assigns another spool to a slot during the print, each with the layer it happened at. The log survives a restart because the record is stored.

At the end, the grams of a filament are divided between the spools by the share of that filament's feed in the layers each spool was in use. The feed comes from the sliced file, as in [grams by layer](grams-by-layer.md). When there is no layer data, the grams are divided by the time or progress at which each change was seen, marked "estimated".

Rules that Bambuddy found by bug:

- A spool assigned to an empty slot at the start of the print is not a swap.
- A change seen with a stale layer from the previous print is ignored until the new print reports its own layer.
- The whole print is never charged to the last spool.
- A slot that changes spool while the same slot continues (the backup is another slot) is a switch of slot, and the log records the slot.

The X2D has two nozzles, so the log is kept for each nozzle. Bambuddy reads the slot feeding each extruder from a field different from the single "current tray" value, because that one names only one slot for the whole printer. Which field the X2D itself reports is not seen on our X2D. The first step is to record the X2D's report through one real print and look.

## Behaviour

1. The owner starts a plate with spool A, 20 grams left, and a second black spool B in the backup slot.
2. At layer 80 spool A runs out. The AMS switches to spool B. spooled logs "layer 80, slot 2".
3. The print ends. spooled sees 60 grams in the plate and a log of two entries.
4. It charges A the feed up to layer 80 and B the rest. The print shows "A 21 g, B 39 g".
5. The owner can correct either number ([correct a print after it is recorded](editable-print-results.md)).

## Edge cases

| Situation | What happens |
|---|---|
| The owner pauses, pulls spool A, puts in spool C and assigns C in spooled | The assignment is logged with the current layer. Grams before the layer go to A, after to C |
| The owner swaps by hand and forgets to tell spooled | The print is charged to the spool that spooled thinks is loaded, and the print is flagged "check the spool" if the slot's material or colour changed in the report |
| The backup slot holds a different material | The printer would refuse or pause. The log shows the switch. Both are charged for what they fed. The case is the [wrong material warning](../spools/wrong-material-warning.md)'s |
| The switch happens while spooled is down | After the restart the current slot is read, and the change is logged at the layer of the first report. The split is marked estimated |
| No layer was seen at the change | The progress of the change is used |
| The printer reports the same slot twice | One log entry |
| The owner assigns the same spool again | No entry |
| A spool is deleted before the print ends | Its share is kept on the print without a spool, and the weight is skipped |
| The log has an entry for a slot with no spool in spooled | The share is kept as "unassigned grams" and the print is flagged |
| Two nozzles print at once | Each nozzle has its own log and its own filament feed. The grams are split by filament, not by nozzle |
| The print fails halfway | [Grams by layer](grams-by-layer.md) gives the total up to the stored layer. This feature splits it |
| An assistant assigns a spool during a print | The same log entry. The history names who did it |
| The backup spool runs out too | The print pauses. The same rules apply to each further change |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The log cannot be stored | Nothing. It is kept in memory and stored at the next report | The log in memory |
| The slot cannot be read from the report | Nothing. The last known slot is kept | The log |
| The feed cannot be read from the file | The split by progress, marked estimated | The log |

## Alternatives

- **Charge the last spool.** Simple, and wrong for a runout.
- **Ask the owner after each print.** Honest, but a chore on a phone.
- **Charge the first spool up to the amount it had left.** Needs the spool's weight to be exact. Rejected.

## Consequences

- Spool weights stay right through a runout.
- The record grows by a few entries for each print with a switch.
- The slot report must be understood on the X2D before this can be trusted.

## Not in this feature

- Setting up the backup in the printer: [filament backup](../spools/filament-backup.md).
- Keeping spool choices when a slot looks empty: [wait before a slot loses its spool](../spools/slot-release-wait.md).
- Loading and unloading: [load and unload](../spools/load-unload.md).

## How we know it works

- A recorded print with one switch at layer 80 gives two shares that add to the plate's grams.
- A spool set on an empty slot at the start gives no extra entry.
- A restart between the switch and the end loses nothing.
- On the real X2D: record the report during a print with a switch. Nobody has done this.

## Open

- Which field reports the slot behind each X2D nozzle. Not seen on our X2D.
- Should a hand swap without an assignment ask the owner at the end? The owner decides.

## Sources

- Bambuddy: backend/app/services/spool_swaps.py, backend/app/services/usage_tracker.py, backend/app/utils/tray_split.py, backend/app/services/bambu_mqtt.py (the tray-change log and the per-extruder slot), CHANGELOG.md (the entries on swaps and on the tray log)
- spooled: apps/api/src/application/use-case/follow-printer.ts, apps/api/src/domain/services/attribute-print.ts, apps/api/src/domain/models/tray-report.ts, apps/api/src/domain/models/printer-slot.ts
