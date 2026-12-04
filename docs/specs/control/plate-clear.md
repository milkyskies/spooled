# Confirming the plate is clear

When a print ends, the parts sit on the build plate. If the next print starts on top of a part, the nozzle drives into it, and the part, the nozzle or the plate can break. The printer does not know whether someone took the parts off. It reports "finished" and then waits.

An example from the shop. The hook coupon plate ends at 14:10. The card says "Finished. Plate not cleared." The owner takes the hooks off, wipes the plate, and taps "Plate cleared". At 18:00 the owner opens the Start sheet for the next run, and the plate check shows as passed. If the owner had forgotten, the sheet would show "Plate not cleared" and the owner would tick it only after looking.

spooled today has three ticks per queued run: Plate washed, Right plate on and Leveling on. They are about the next run's setup, and the owner sets them by hand. spooled has no memory of whether the previous print's parts were taken off. A print ends and the next one can start from anywhere without a question. Bambuddy has this gate as a per-printer flag, and a camera check that compares the plate with a reference picture.

**Status.** the tick is built (as built below); the camera check is not · **Owns.** the cleared state of the plate, who may set it, what it blocks, and the camera check that may come later · **Needs.** nothing for the tick. LAN live view and the camera for the later check · **Size.** small for the tick, medium for the camera check

## Decision

spooled keeps one state for the build plate, with four values: cleared, not cleared, not known and in use. A print that spooled sees ending, in any way (finished, failed or cancelled), sets it to not cleared. A print that ended while spooled was away sets it to not known. A print that starts, from anywhere, sets it to in use. Only the owner's tap sets it to cleared.

The owner decided on 2026-12-03 that a print may start from spooled only while the plate is cleared ([starting a print](start-print.md)). The check is the same for the owner's Start and an assistant's StartPrint. A value other than cleared shows "Plate not cleared" on the Start sheet, and the owner can tap Plate cleared there after looking. The state never blocks a print started from Studio or the printer's screen, because spooled cannot stop those.

The owner clears the plate today, by a tap on the printer card or on the Start sheet. Later an agent may clear it by judging a camera still, once the owner trusts it. Each change records who cleared the plate as a kind with the time: `owner` now, and `agent` with the agent's name and the still it judged later. The column holds either kind, so the agent needs no migration.

The tick comes first and stands alone. The camera check may clear the plate later, once the owner trusts it.

"Plate cleared" and "Plate washed" stay two separate things, as the owner decided on 2026-12-03. Cleared means the parts are off. Washed means the surface is clean for the next run, and it stays in the run's ticks as today.

## Behaviour

1. The print ends. The card shows "Finished" and "Plate not cleared" with a button, Plate cleared, and a failed print adds "Remove all plastic from the plate".
2. The owner removes the parts and taps Plate cleared. The card shows "Plate cleared at 14:32".
3. The tap needs no confirmation. A tap by mistake is undone with an Undo button, shown beside "Plate cleared at 14:02" for as long as no print has started. A check mark in the success colour leads the cleared line, so the Undo button never reads as a label.
4. The Start sheet shows the state. Not cleared or not known fails the check, and the line's Plate cleared button sets the same state.
5. The button is hidden while a print runs, because nothing is ready to clear.

The state lives in spooled's database, in the `plate_clearance` table. Each change is a row with the state, who cleared it, the sender and the time, and the latest row is the state now. A change a printer report made has the sender "printer". The REST routes are `GET /api/printer/plate`, `POST /api/printer/plate/cleared` and `POST /api/printer/plate/not-cleared`, and the assistants read it with GetPlateClearance. It survives a restart of the server and a power cycle of the printer. Bambuddy keeps its flag in its database for this reason: after its printer's automatic power off the printer boots into idle with no memory of the finished print, and a flag that lived in memory let the next print through.

## Edge cases

| Situation | What happens |
|---|---|
| spooled is offline when the print ends | The end is not seen. The state is "not known" and the card says "The last print ended while spooled was away. Is the plate clear?" |
| The printer is switched off and on after a print | The state stays as it was. A printer that reports idle after boot does not mean cleared |
| A whole print ran while spooled was away, after the last tap | The state still says cleared, but a start from spooled compares the printer's start time of its last print with the tap and refuses with "The plate is not cleared" |
| The server restarts after a print ended | The state is read from the database. Nothing changes |
| The first report after a connection shows a finished print spooled never saw run | The state is "not known" until the owner taps. The recorder records no job for it, as it does today |
| The owner taps Plate cleared while the printer is offline | Accepted, because the tap changes only spooled's state. Bambuddy made the same choice after an owner could not release the gate for a printer that was powered down |
| A print starts from Studio or the printer's screen | The state becomes "in use", and it becomes "not cleared" when that print ends |
| Two phones tap Plate cleared | The state is the same. The log keeps both rows |
| An assistant asks to mark the plate cleared | No tool does it. A plate being clear is a fact about the room, and only the owner's tap can say it today |
| An assistant asks to start a print while the plate is not cleared | Refused with "The plate is not cleared" |
| The owner taps by mistake | Undo takes the tap back until the next print starts |
| A cancelled print leaves the plate with a half-printed part | The same: not cleared until the owner says so |
| A run is queued for a plate other than the one on the bed | Outside this feature. The "Right plate on" tick covers it |
| The printer's build plate code is shared by several plates | The camera check cannot tell the plates apart by code. The reference pictures must be kept per plate type, not per code |
| The camera check is on and the camera is down | The check says "not known" and the tick still works |

## The later camera check

Not built. When the owner has LAN live view on, an agent can judge one picture of the plate after a print ends. Until the owner trusts it, the agent only adds a warning to the card: "Something may still be on the plate", with the picture, and the tick stays the gate. Once the owner trusts it, the agent may clear the plate, recorded as an `agent` with its name and the still it judged.

- **Needs.** LAN live view, which our X2D has off (its camera port refused connections on 2026-12-01), and a reference picture of the empty plate for each build plate type the owner uses, taken by the owner on purpose. Bambuddy keeps up to five references per printer and compares a box in the lower middle of the frame. A difference above one percent of the pixels counts as "not empty". Those are Bambuddy's numbers, and neither has been tried on the X2D.
- **Light.** The chamber light must be on for a fair picture. spooled has no light command, so a dark chamber gives "cannot tell".
- **What it can say.** "Something may be on the plate", "looks empty", or "cannot tell" when the light is off, the reference is missing or the camera is down. "Looks empty" clears the plate only once the owner trusts the check. A false "empty" costs a crash, and a false "not empty" costs a glance.
- **Mistakes to expect.** Scraps of purge waste, a smudge, a different plate type or a change of room light will all differ from the reference. Textured and smooth plates look different. The owner can answer "It is fine", and the answer is logged so the warning can be tuned.
- **Where the pictures live.** The reference pictures and the picture taken after each print belong to [print photos](../records/print-photos.md) and [camera](../eyes/camera.md). Both specs decide how long they are kept.

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The state cannot be saved | "Could not save. Tap again" | The old state |
| The camera picture fails | "Could not check the plate" | Nothing. The tick is unchanged |
| The reference picture is missing | "No reference picture for this plate type" | Nothing |

## Alternatives

- **No state, only the confirmation line on the Start sheet.** Cheapest. It asks once the owner is already starting, when the plate may be across the room. A tap at the printer, when the parts come off, is where the fact is known.
- **Clear automatically when the printer reports idle.** Idle says nothing about the plate.
- **Camera only, from the start.** A false "empty" crashes the nozzle. The tick comes first, and the camera earns the owner's trust before it clears anything.
- **A hard gate for every start, including Studio.** spooled cannot stop a start from Studio.

## Consequences

- One more tap after every print.
- The Start sheet gains a check that can fail for an owner who forgot to tap, even though the plate is clear. That costs one tap on the sheet.
- The state needs a place in the database, and each tap leaves a log row with its sender.
- The camera check pulls LAN live view and picture storage into one small feature.

## Not in this feature

- The checks for a run's setup and spools: [starting a print](start-print.md).
- Alerts that the plate is not clear: [phone alerts](../eyes/phone-alerts.md).
- An automatic unattended start after a plate is cleared: [queue times](queue-times.md) states which checks it needs.

## How we know it works

- Tests: the state is not known before anything is recorded, the owner's tap clears it with the owner as the kind, Undo takes back the tap, a second undo is refused, and a print that starts sets it in use with the sender "printer" and leaves nothing to undo.
- Tests of starting a print: a start while the plate is not cleared is refused.
- A finished print makes the card say "Plate not cleared". Not tried on the real printer.
- A restart of the server keeps the state, because it is a row in the database.
- On the real X2D, for the later camera check: whether the plate is visible from the camera at all, how a reference compares across the owner's build plates. Not seen.

## Open

- Whether LAN live view goes on for the camera check, and when the owner trusts an agent to clear the plate. The owner decides.

A failed print's note, such as "stringy mess on the plate", is out of scope, as the owner decided on 2026-12-03.

## Sources

- Bambuddy: backend/app/services/printer_manager.py (the awaiting flag and its storage), backend/app/api/routes/printers.py (the clear-plate route), backend/app/services/print_scheduler.py (the gate), backend/app/services/plate_detection.py, CHANGELOG.md (issues 961, 1865, 2864)
- spooled: docs/data-model-phase-2.md (the ticks of a queue entry), apps/api/src/domain/services/print-tracker.ts, apps/api/src/application/use-case/clear-plate.ts, apps/api/src/application/use-case/follow-plate-clearance.ts, apps/web/src/features/now/components/plate-clearance-line.tsx
