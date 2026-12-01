# Skip an object

A plate often holds several copies of one part. When one copy comes loose or warps, the rest of the plate can still finish, and a skip tells the printer to stop printing that one copy and carry on with the others. The printer's own screen has this, and so does Bambu Studio.

An example from the shop. The hook coupon plate prints four hooks. At layer 60 the owner sees on the camera that the front left hook has come off the plate. The owner opens Skip on the Now screen, taps the hook at the front left on a small drawing of the plate, confirms, and the printer stops printing that hook. Three hooks finish. Without the skip, the printer would go on laying plastic over a loose part and might tangle the head.

spooled sends no command today and cannot name the objects of a plate. It does read the sliced file's list of filaments over FTPS from the printer's external storage, and it never reads the object list. Every command here goes through [sending commands to the printer](printer-commands.md).

**Status.** proposed, not built · **Owns.** how the owner picks objects to skip, what the printer is told, and how a skipped object reaches the record · **Needs.** the printer connection, Developer Mode, and the sliced file of the running print · **Size.** medium

## Decision

Proposal: a Skip button on the printer card while a print runs or is paused, opening a sheet with a drawing of the plate and a list of its objects. The owner taps one or more objects and confirms. The sheet needs the sliced file of the running print, because only that file says which objects exist, what they are called and where they stand. Without the file the button says "The object list is not available for this print" and nothing is sent.

Proposal: the file comes from spooled's own copy, never from a guess. A print started from [starting a print](start-print.md) has its file. A print sent from Studio goes to the printer's internal memory, which spooled cannot read, so its objects are unknown unless the owner gives spooled the file ([stored sliced file](../records/stored-sliced-file.md)). On our X2D the printer showed no external storage on 2026-12-01, which is why a Studio print is the usual case today.

## Behaviour

1. The owner taps Skip. spooled finds the running print's file by the printer's own job number and plate number, never by the plate's name alone. Bambuddy found that matching by name offered the objects of an older print of the same name, and that an all-plates file lists every plate's objects, so the sheet shows only the running plate's.
2. The sheet shows a drawing of the plate with one numbered mark per object, from the positions in the file, and below it a list: "1 Hook, front left" and so on. Copies of one part get a number and a position word, because their names are identical. Already skipped objects are crossed out.
3. The owner taps one or more marks. Selecting an object highlights it in both the drawing and the list.
4. Confirm reads "Skip hook 2 (front left)? The printer will not print it. This cannot be undone." With several objects it names each one.
5. spooled sends the skip and waits up to 60 seconds for the printer's skipped list to show the object. Sixty seconds is Bambuddy's wait. The mark stays "skipping" until the list agrees, then turns crossed out.
6. If the printer's list does not show the object after the wait, the mark returns to normal and the card says "The printer did not skip this object". Bambuddy takes the same step back, because it once showed objects as skipped on its own word while the printer printed them.

Skipping is allowed from the second layer on. Bambuddy's sheet requires a layer above the first. Why is not checked.

When the owner selects every remaining object, the sheet says "This stops the print" and sends nothing. The Stop button's own confirmation ([pause, resume and stop](pause-resume-stop.md)) takes over, which keeps the grams and the cancelled record in one place.

## What the record learns

A skipped object changes what the run produced. The finished print's record gets the list of skipped objects and a note "1 of 4 skipped". The run still counts as a success, and it needs review, because the plate's recorded outputs assume every copy came out. At the end, the owner is asked how many items came out, with the answer pre-filled as the total minus the skipped objects ([outcome question](../records/outcome-question.md)). Which product item each object stands for is not in the file, so for a plate of mixed parts the owner answers by hand. The queue entry's demand drops by the items made, so the order still owes the missing ones and [the plan](../records/orders-owed-prints.md) adds a run for them.

The grams of a skipped object are not subtracted today. [Grams by layer](../records/grams-by-layer.md) owns that question, because the printer stops printing the object from the moment of the skip, and the plate's grams are then too high.

## Edge cases

| Situation | What happens |
|---|---|
| The print came from Studio and the file is not known | The button says the list is not available. Nothing is sent |
| The file is known but the print is a multi-plate file | Only the running plate's objects are shown |
| Two plates of different designs share a name | spooled uses the printer's job number to pick the file. Without a match, the list is not available |
| Two phones skip different objects at once | The skips are sent one after the other, each after the previous settles, so the printer's list stays in order |
| Two phones skip the same object | The second joins the first wait |
| An assistant asks to skip | Refused ([sending commands](printer-commands.md)). The assistant can read the printer's skipped list |
| The print pauses (filament, error) and then the owner skips | Allowed, because Bambuddy allows it while paused. Whether the X2D takes it while paused is not checked on our X2D |
| The printer's skipped list shows an object the owner never skipped | It is shown as skipped. Someone used the printer's screen or Studio. The log says "state changed at the printer" |
| The connection drops after the send | "Not known". After the reconnect, the printer's own list says which objects are skipped, and the marks follow it |
| spooled restarts during a print | Skipped marks come from the printer's list, which the printer keeps. Nothing is stored by spooled |
| A skip is confirmed on an object that is already done | The printer ignores it. "No effect seen" appears after the wait |
| The print ends before the wait is over | The wait stops. The record still keeps the skipped list that was seen |
| An object has support printed by the right nozzle | Whether the printer also skips that support is not checked on our X2D |
| Only one object is on the plate | The button is hidden. Stop is the right control |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The file cannot be read | "The plate's file is damaged or missing" | A log row |
| An object number is not in the file | The sheet never sends numbers it did not list | Nothing |
| The printer refuses | The printer's reason, and the mark returns to normal | A log row |
| Developer Mode off | "Developer Mode is off on the printer" | A log row |
| No effect seen | "The printer did not skip this object" | A log row |

## Alternatives

- **Pick from a list of names only.** Works for plates of different parts, and fails for four identical hooks.
- **Pick from a photo of the plate.** A camera picture shows the real plate, but needs LAN live view ([camera](../eyes/camera.md)), and the printer's numbering is only in the file.
- **Read the file from the printer.** Works only for external storage. Our X2D showed none on 2026-12-01.
- **Skip by layer count.** The printer's command takes object numbers, so this is not possible.

## Consequences

- The sliced file becomes something spooled must hold for each print, or the feature stays empty for Studio prints.
- A run with a skipped object no longer counts as a plain success.
- The drawing of the plate is spooled's own and must be tested against the printer's numbering on the real plate.

## Not in this feature

- Stopping the whole print: [pause, resume and stop](pause-resume-stop.md).
- Spotting a loose part by camera: [failure spotting](../eyes/failure-spotting.md).
- Choosing which plate to print and its filaments: [starting a print](start-print.md).

## How we know it works

- A plate of four hooks, three skipped one by one, ends with one hook and a note "3 of 4 skipped".
- A print from Studio with no file shows no list and sends nothing.
- A skip the printer ignores returns the mark to normal after the wait.
- A restart of spooled during a print keeps the printer's own skipped marks.
- On the real X2D with Developer Mode on: whether the printer's numbers match the numbers in the file, whether a skip works on layer two, while paused, and for objects with supports from the right nozzle. None of this has been seen.

## Open

- Whether spooled stores the file of every print it sees, so a Studio print can be skipped. The owner decides, with [stored sliced file](../records/stored-sliced-file.md).
- Whether the second layer is the right earliest moment. Not checked on our X2D.
- How a skipped object reaches stock when objects are not identical. The owner decides.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (skipping objects and checking the printer's list), backend/app/api/routes/printers.py (the object list and the skip route), frontend/src/components/SkipObjectsModal.tsx, CHANGELOG.md (issues 2522, 3327 and the skip entries)
- spooled: apps/api/src/infrastructure/printer/slice-info.ts, apps/api/src/infrastructure/printer/print-file-paths.ts, apps/api/src/infrastructure/printer/bambu-files.ts, docs/data-model-phase-2.md (print jobs and queue entries)
