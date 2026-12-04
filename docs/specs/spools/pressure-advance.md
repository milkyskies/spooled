# Pressure advance values per spool and nozzle

Pressure advance tunes how much the extruder pushes ahead of a move, and each filament on each nozzle needs its own value. Bambu calls the value K. The printer keeps a table of calibrated entries, each with a name, a value, a filament, a nozzle size and a flow type, and every slot points at one entry by the printer's own calibration number. A slot pointing at no entry prints with a default value.

Two things go wrong. The printer can forget which entry a slot points at. Bambuddy's issue 3219 is a power-cycled printer that came back with every slot on the default while spools and tags looked unchanged, and queued prints went out on the default. And on a printer with two nozzles, the same calibration number means a different entry on each nozzle (Bambuddy's issues 2854 and 3044).

With this feature, spooled shows the value each slot uses, keeps the owner's calibrated value per spool and nozzle, and puts the right entry back when the printer has lost it. Example: the owner calibrated the black PETG on the left nozzle and spooled saved "black PETG, left nozzle, its value". After a power cut, slot 2 reports the default again, and spooled selects the saved entry once the printer is idle.

**The Studio route.** spooled sends nothing to the printer itself, not even a read, and Developer Mode stays off. Each slot's selection and value arrive in the printer's regular reports. The printer's whole table does not: Bambuddy asks for it with a command of its own, and spooled never sends one. Bambu Studio shows the table in its Calibration tab, under Flow Dynamics, in the dialog that manages saved results. Re-selecting an entry for a slot is the slot edit dialog on Studio's Device tab, which [slot write-back](slot-write-back.md) owns. Both go through the Studio driver ([commands through Bambu Studio](../control/through-studio.md)), and no recorded tree holds either dialog yet, so both are open questions below.

Today spooled reads no calibration data and stores none.

**Status.** proposed, not built · **Owns.** the pressure advance value of a spool on a nozzle, the screens that show the printer's entries, and putting a lost selection back · **Needs.** the printer connection to read each slot's value, and the Studio driver on the owner's Mac to read the table and to restore · **Size.** large

## Decision

Proposal, in three steps:

1. **Read.** Show each slot's value, and a screen listing the printer's entries per nozzle.
2. **Save.** Keep a value per spool and per owned nozzle, saved from the printer's table with one tap.
3. **Restore.** Re-select a saved entry for a slot whose selection is lost. Off until the owner switches it on.

A value belongs to a spool and a physical nozzle, not to a side. spooled already records owned nozzles with their diameter and flow. Swapping the hardened steel nozzle for the spare high flow one changes the value, and the saved values stay with the nozzle they were measured on.

Restore never overrides a real choice. A slot that points at an entry, even a different one, is left alone, because the owner may have picked it in Bambu Studio or on the screen. A slot the owner deliberately set to the default is left alone too, as long as spooled has seen that choice. The restore only fills the "lost" case.

spooled does not run calibrations and does not add or delete entries in the printer's table. Those start prints and heat nozzles, and they belong to [printer commands](../control/printer-commands.md).

## Behaviour

1. Each slot card shows its value under the material, such as its number, or "default" when the slot has no selection, or "not known".
2. The pressure advance screen lists the printer's entries for the nozzle size fitted on each side: name, value, filament and flow. It shows when the table was read.
3. Next to an entry, "Save for this spool" stores its value for the spool in the matching slot and the nozzle on that side.
4. With the restore switch on and the printer idle, a loaded slot that has lost its selection gets the saved entry for its spool and nozzle re-selected. The slot's card shows "Put back".
5. After the selection is sent, the report is watched. Thirty seconds later, if the slot still has no selection, it is tried again, up to three times. Both numbers are Bambuddy's. After three, spooled gives up on that slot until it changes, and says "The printer will not take this entry. Check that it still exists."

## Edge cases

| Situation | What happens |
|---|---|
| The printer does not answer the table read | The screen says "Not known". It never reads as "no entries" (Bambuddy's issue 3404). Nothing is restored from an unread table |
| The table answer belongs to another nozzle size | It is stored under the size it names, and never as the whole table. Another app's query can cause this (Bambuddy's issue 2854) |
| The same calibration number exists on both nozzles | A slot is resolved through the nozzle it feeds, never by the number alone |
| It is not known which nozzle a slot feeds | No value is shown as certain, and nothing is restored. A wrong guess would bind the other nozzle's value. Not confirmed for the AMS 2 Pro on our X2D |
| The fitted nozzle is unknown or contradicted | Same as above. See the nozzle rules in [data model phase 2](../../data-model-phase-2.md) part L |
| The spool has a value for one nozzle but not the other | Only the saved nozzle is restored. The other keeps whatever the slot has |
| The spool has no saved value | Nothing happens. The slot stays on the default |
| The saved entry is gone from the printer's table | The restore finds no match by name, value, filament and flow, and does not send. The slot card says "Saved value not on the printer" |
| The saved value no longer matches the entry of that name | It is treated as gone. The owner chooses again |
| The slot points at another real entry | Left alone. See the decision |
| A print is running, being prepared or paused | Nothing is sent. Bambuddy's idle states are idle, finished and failed |
| A print is about to start from Studio | spooled cannot hold it back. Once the printer is idle and a slot is lost, the restore runs, and a print started in the same minute may still use the default |
| spooled restarts | Saved values are in the database. The table is read again on the first connection. A slot's retry count starts over |
| The connection drops mid-restore | The sent selection may have landed. The next report decides. Nothing is repeated beyond the three tries |
| Two phones or an assistant save different values for one spool and nozzle | The later save replaces the earlier one. The screen shows who and when |
| A spool is moved to another slot | The value follows the spool and the nozzle that slot feeds |
| A calibration run is reported as a print | It is not recorded as a print job. Bambuddy recognises its subtask names (the automatic line, the manual line and the manual pattern runs) and skips them. The names on our X2D are not seen |
| The owner changes the slot's selection on the printer's screen | The report shows a real entry or the default. A chosen default is respected once it is seen |
| Slot name changed by [slot write-back](slot-write-back.md) | The write may clear the selection. Not checked. The restore then puts it back when idle |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The table read fails | "Could not read the printer's entries" | The last table, marked with its age |
| The selection is refused | The driver's reason, or the printer's, once | The saved value |
| The selection is not confirmed | "Sent, not confirmed" | The saved value, tried up to three times |
| The save fails | "Could not save" | The old saved value |

## Alternatives

- **Keep the printer's calibration number with the value.** Simple, but numbers change when entries are added or removed, and they differ per nozzle. Rejected.
- **Re-select on every change of the report.** Bambuddy removed it, because it undid choices made in Studio (see its changelog).
- **Show nothing and let the printer handle it.** What happens today, and a lost selection is invisible.

## Consequences

- A power cut no longer costs a calibration.
- A value is trusted only when the nozzle is known.
- Another app asking the printer for its table must not corrupt spooled's view.

## Not in this feature

- Running calibrations, and adding, editing or deleting entries on the printer.
- Choosing the slicer's own pressure advance setting.
- Backing up the printer's table to Git, as Bambuddy can.

## How we know it works

- A table for one nozzle size never replaces the other's.
- A slot that points at a real entry is never touched.
- A slot with a lost selection gets its entry after idle, and stops after three tries.
- On the real X2D through Studio: read the table in Studio's Flow Dynamics dialog, calibrate one filament, switch the printer off and on, and see what each slot reports.

## Open

- Can the Studio driver read the printer's table from Studio's Flow Dynamics results dialog? No tree of it is recorded. If not, the screen of entries is not built, and the owner decides whether the per-slot values from the reports are enough.
- Does Studio's slot edit dialog let the driver pick an entry by name for one nozzle side? Not recorded. Without it, Restore is not built.
- Does the X2D drop its selections at a power cycle, as the X1 Carbon did? Not seen on ours.
- Does the owner want the restore on? The owner decides.

## Sources

- Bambuddy: backend/app/services/kprofile_drift.py, backend/app/services/slot_kprofile.py, backend/app/services/slot_nozzle.py, backend/app/api/routes/kprofiles.py, frontend/src/components/KProfilesView.tsx, CHANGELOG entries for issues 2854, 3044, 3219 and 3404
- spooled: docs/data-model-phase-2.md part L, apps/api/src/domain/models/nozzle.ts, apps/api/src/infrastructure/printer/fitted-report.ts
