# Carry on from another spool when one runs out

Bambu's printers have a setting called AMS Filament Backup, also called auto refill. When a spool runs out in the middle of a print, the printer looks for another loaded spool of the same filament and colour, and carries on from it. Without the setting, the print pauses and waits for the owner to feed the slot again.

This matters to spooled because it records grams per spool. A 400 g print that started on a spool with 100 g left and finished on a second spool looks, in the printer's final report, as if the second spool printed all of it. Bambuddy's changelog describes exactly that, the whole print charged to the spool that only finished it while the spool that ran dry was charged nothing.

With this feature, spooled shows whether the printer's backup setting is on, lets the owner switch it, splits a print's grams between the spools that really fed it, and says which slot the printer waits for when it pauses. Example: the white PETG in slot 1 runs dry at layer 120 of 300, the printer continues from the second white PETG in slot 3, and the job records 40 percent on the first spool and 60 percent on the second.

**The Studio route.** Reading the setting and splitting the grams send nothing: both come from the printer's reports. Switching the setting goes through Bambu Studio by way of the Studio driver ([commands through Bambu Studio](../control/through-studio.md)). Studio's Device tab has an "Auto-refill" button and an "AMS Settings" button under the AMS panel; both are in the recorded tree `apps/studio-driver/fixtures/device-printing.tree.md`. The backup switch itself is inside the dialog one of them opens, and no recorded tree holds that dialog yet. Developer Mode stays off.

Today spooled neither reads the setting nor follows which slot feeds a print. It charges each filament of the sliced file to the slot the file's mapping names.

**Status.** proposed, not built · **Owns.** the backup setting, and how a print's grams are split when the printer switches spools · **Needs.** the printer connection to read and to split, the Studio driver on the owner's Mac to switch the setting · **Size.** medium

## Decision

Proposal: read the setting always, switch it only when the owner asks, and split the grams by the layers printed from each slot. spooled never turns the setting on by itself. The owner may leave it off for good, because a print that pauses on a runout is safe and a print that carries on from a spool of a slightly different batch may show a colour change.

When the switch is missed (a restart, a lost connection), the job is stored for review with a note, and nothing is guessed.

## Behaviour

1. The printer card shows "Filament backup: on", "off" or "not known". The X2D repeats its configuration in its regular reports. Not seen on our X2D, and it is how Bambuddy reads the setting for it.
2. The owner taps the setting. The phone says what changes: "When a spool runs out, the printer will carry on from another spool of the same filament and colour." One button confirms.
3. spooled sends the change. It does not trust the printer's acknowledgement as the new state, because Bambuddy's issue 3040 shows an acknowledgement repeating the old value. It waits for the next regular report, and shows "Switching" until then.
4. During a print, spooled notes every change of the slot that feeds it, with the layer and the time.
5. When the print ends, the job's grams per filament are split by the layers printed from each slot. Each part is charged to the spool in that slot at that moment. The split is shown on the job.
6. When the print pauses on a runout, the card says "Slot 1 ran out. The printer is waiting for filament in slot 3." The slot the printer wants can differ from the one that ran out when the backup is on. If spooled cannot tell, it says "Check the printer's screen".

## Edge cases

| Situation | What happens |
|---|---|
| The backup setting is off and a spool runs out | The print pauses. The card says which slot ran out. The owner feeds the same slot, and nothing is split |
| A runout switches slots, and the first spool had grams left on record | The first spool is set to what remains after its share. The spool never goes below zero |
| spooled restarts during a print | The slot changes seen so far are already stored. After the restart, spooled keeps listening. Changes during the restart are missing, so the job is marked for review if the final slot differs from the mapped one |
| The connection drops for a while during a print | Same as a restart. A final slot that differs from the mapped one marks the job for review |
| The printer pauses and the owner feeds the backup slot by hand | The slot change is recorded as a switch at the layer where the print resumed |
| The owner swaps a spool in the same slot after the runout | The printer refuses a setting for the slot it is printing from, so the new spool shows as "not taken yet". The new spool is charged for what it printed. See [slot write-back](slot-write-back.md) |
| A print started from Studio | spooled follows the slot changes in the report the same way, since they do not depend on who started the print |
| Cancelled or failed print after a switch | Grams are split by layers up to the last layer reached, as [grams by layer](../records/grams-by-layer.md) proposes |
| The switch happens on the right nozzle's feed while the left nozzle prints | Not checked on our X2D. Both nozzles can draw from the AMS, and which slot feeds which nozzle is not confirmed. The split is by slot, so it holds either way |
| Two phones toggle the setting at once | The last command wins. Each phone shows "Switching" until the printer's report settles |
| An assistant toggles the setting | It must state that the owner approved. The tool refuses a call without it |
| The report shows the setting off after the owner turned it on | The card shows the printer's state and says "The printer reports it as off" |
| Only one spool of that filament is loaded | Nothing to switch to. The print pauses as without backup |
| The external holder runs out | Not checked whether it can be a backup. The card does not promise it |
| Layers are not known for a switch (the report lacked them) | The job is stored for review, and the note says the split is missing |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The Studio driver cannot press the switch, or Studio is not running | The driver's reason | The old setting is shown |
| The printer's report does not show the change | "The printer did not take the change" | The old setting is shown |
| No report confirms the change within a minute | "Could not confirm" | The last reported setting |
| The slot changes cannot be saved | Nothing during the print. The job is marked for review at the end | What was saved before |

## Alternatives

- **Charge the whole print to the slot the file names.** What spooled does now, and it is wrong whenever a switch happens.
- **Charge it all to the last spool.** Bambuddy's old behaviour.
- **Split by remaining percent the printer reports.** Third-party spools report no remaining amount, so it is unusable here.

## Consequences

- Spool grams stay right after a runout.
- A job needs a list of slot changes, kept while it prints.
- The owner can see at a glance whether a long print will pause or carry on.

## Not in this feature

- Which spool the printer should pick as a backup: the printer decides from its own report of filament and colour. Bambuddy's issue 1824 shows that two rolls with the same name can differ in the stored preset.
- Feeding a slot by hand after a runout: [load and unload](load-unload.md).
- Releasing the emptied slot's spool: [slot release wait](slot-release-wait.md).

## How we know it works

- A replayed report of one print with a switch gives two charges that add to the file's grams.
- A restart in the middle keeps the earlier switches.
- A toggle shows "Switching" until the report agrees.
- On the real X2D: load two spools of one filament, set one nearly empty, and print.

## Open

- Which dialog holds the backup switch, "Auto-refill" or "AMS Settings", and what the switch is called there. Nobody has opened either on the real Studio. Until a tree of the dialog is recorded, switching is not built and the card only reads the setting.
- Does the owner want the setting on? The owner decides.
- Is a split by layers close enough, or should the sliced file's grams per layer be used? [Grams by layer](../records/grams-by-layer.md) decides.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py, backend/app/services/usage_tracker.py, CHANGELOG entries for issues 1766, 1793, 1824, 2587 and 3040
- spooled: apps/api/src/domain/services/attribute-print.ts, apps/api/src/application/use-case/follow-printer.ts, docs/data-model-phase-2.md parts E and G
