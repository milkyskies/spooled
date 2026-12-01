# Confirming the plate is clear

When a print ends, the parts sit on the build plate. If the next print starts on top of a part, the nozzle drives into it, and the part, the nozzle or the plate can break. The printer does not know whether someone took the parts off. It reports "finished" and then waits.

An example from the shop. The hook coupon plate ends at 14:10. The card says "Finished. Plate not cleared." The owner takes the hooks off, wipes the plate, and taps "Plate cleared". At 18:00 the owner opens the Start sheet for the next run, and the plate check shows as passed. If the owner had forgotten, the sheet would show "Plate not cleared" and the owner would tick it only after looking.

spooled today has three ticks per queued run: Plate washed, Right plate on and Leveling on. They are about the next run's setup, and the owner sets them by hand. spooled has no memory of whether the previous print's parts were taken off. A print ends and the next one can start from anywhere without a question. Bambuddy has this gate as a per-printer flag, and a camera check that compares the plate with a reference picture.

**Status.** proposed, not built · **Owns.** the cleared state of the plate, who may set it, what it blocks, and the camera check that may come later · **Needs.** nothing for the tick. LAN live view and the camera for the later check · **Size.** small for the tick, medium for the camera check

## Decision

Proposal: spooled keeps one "plate cleared" state for the printer, with three values: cleared, not cleared and not known. A print that spooled sees ending, in any way (finished, failed or cancelled), sets it to not cleared. Only the owner's tap on the printer card sets it to cleared. A print that starts, from anywhere, sets it to in use, because someone put a plate in.

Proposal: in [starting a print](start-print.md) the state is one of the checks on the sheet. A value other than cleared shows "Plate not cleared" there, and the owner can tick it on the sheet after looking. The state never blocks a print started from Studio or the printer's screen, because spooled cannot stop those.

Proposal: the tick comes first and stands alone. The camera check is a later step that can only raise a doubt. It can never mark the plate as cleared.

Proposal: "Plate cleared" and "Plate washed" stay two separate things. Cleared means the parts are off. Washed means the surface is clean for the next run, and it stays in the run's ticks as today. Whether the owner wants one tap instead of two is open.

## Behaviour

1. The print ends. The card shows "Finished. Plate not cleared" with a button, Plate cleared, and a failed or cancelled print adds "Remove all plastic from the plate".
2. The owner removes the parts and taps Plate cleared. The card shows "Plate cleared at 14:32".
3. The tap needs no confirmation. A tap by mistake is undone with "Not cleared", shown beside the state for as long as no print has started.
4. The Start sheet shows the state. Not cleared or not known fails the check, and tapping the line ticks it, which sets the same state.
5. The button is hidden while a print runs, because nothing is ready to clear.

The state lives in spooled's database. It survives a restart of the server and a power cycle of the printer. Bambuddy keeps its flag in its database for this reason: after its printer's automatic power off the printer boots into idle with no memory of the finished print, and a flag that lived in memory let the next print through.

## Edge cases

| Situation | What happens |
|---|---|
| spooled is offline when the print ends | The end is not seen. The state is "not known" and the card says "The last print ended while spooled was away. Is the plate clear?" |
| The printer is switched off and on after a print | The state stays as it was. A printer that reports idle after boot does not mean cleared |
| The server restarts after a print ended | The state is read from the database. Nothing changes |
| The first report after a connection shows a finished print spooled never saw run | The state is "not known" until the owner taps. The recorder records no job for it, as it does today |
| The owner taps Plate cleared while the printer is offline | Accepted, because the tap changes only spooled's state. Bambuddy made the same choice after an owner could not release the gate for a printer that was powered down |
| A print starts from Studio or the printer's screen | The state becomes "in use", and it becomes "not cleared" when that print ends |
| Two phones tap Plate cleared | The state is the same. The log keeps both rows |
| An assistant asks to mark the plate cleared | Refused. A plate being clear is a fact about the room, and only the owner's tap can say it |
| The owner taps by mistake | "Not cleared" undoes it until the next print starts |
| A cancelled print leaves the plate with a half-printed part | The same: not cleared until the owner says so |
| A run is queued for a plate other than the one on the bed | Outside this feature. The "Right plate on" tick covers it |
| The printer's build plate code is shared by several plates | The camera check cannot tell the plates apart by code. The reference pictures must be kept per plate type, not per code |
| The camera check is on and the camera is down | The check says "not known" and the tick still works |

## The later camera check

Proposal, not for the first version. When the owner has LAN live view on, spooled can take one picture of the plate after a print ends and compare it with a reference picture of the empty plate, and it adds a warning to the card: "Something may still be on the plate", with the picture. The tick stays the gate.

- **Needs.** LAN live view, which our X2D has off (its camera port refused connections on 2026-12-01), and a reference picture of the empty plate for each build plate type the owner uses, taken by the owner on purpose. Bambuddy keeps up to five references per printer and compares a box in the lower middle of the frame. A difference above one percent of the pixels counts as "not empty". Those are Bambuddy's numbers, and neither has been tried on the X2D.
- **Light.** The chamber light must be on for a fair picture. Bambuddy waits two and a half seconds after switching the light on. Switching the light is a command, so the owner enables it in settings, and the light is returned to its earlier state afterwards.
- **What it can say.** "Something may be on the plate", "looks empty", or "cannot tell" when the light is off, the reference is missing or the camera is down. "Looks empty" never ticks the box. A false "empty" costs a crash, and a false "not empty" costs a glance.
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
- **Camera only.** A false "empty" crashes the nozzle. The tick comes first.
- **A hard gate for every start, including Studio.** spooled cannot stop a start from Studio.

## Consequences

- One more tap after every print.
- The Start sheet gains a check that can fail for an owner who forgot to tap, even though the plate is clear. That costs one tap on the sheet.
- The state needs a place in the database, and each tap leaves a log row with its sender.
- The camera check pulls LAN live view, light control and picture storage into one small feature.

## Not in this feature

- The checks for a run's setup and spools: [starting a print](start-print.md).
- Alerts that the plate is not clear: [phone alerts](../eyes/phone-alerts.md).
- An automatic unattended start after a plate is cleared: [queue times](queue-times.md) states which checks it needs.

## How we know it works

- A finished print makes the card say "Plate not cleared".
- A tap makes the Start sheet show the check as passed.
- A restart of the server keeps the state.
- A print that ended while spooled was off shows "not known".
- An assistant's attempt to set the state is refused.
- On the real X2D, for the later camera check: whether the plate is visible from the camera at all, how a reference compares across the owner's build plates, and whether the light settle time suffices. Not seen.

## Open

- Whether to merge "Plate washed" into this tap. The owner decides.
- Whether the camera check is wanted, and whether LAN live view goes on. The owner decides.
- Whether the state should also hold a failed print's note, such as "stringy mess on the plate". The owner decides.

## Sources

- Bambuddy: backend/app/services/printer_manager.py (the awaiting flag and its storage), backend/app/api/routes/printers.py (the clear-plate route), backend/app/services/print_scheduler.py (the gate), backend/app/services/plate_detection.py, CHANGELOG.md (issues 961, 1865, 2864)
- spooled: docs/data-model-phase-2.md (the ticks of a queue entry), apps/api/src/domain/services/print-tracker.ts
