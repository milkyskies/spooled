# Skip an object

A plate often holds several copies of one part. When one copy comes loose or warps, the rest of the plate can still finish, and a skip tells the printer to stop printing that one copy and carry on with the others. The printer's own screen has this, and so does Bambu Studio's Device tab.

An example from the shop. The hook coupon plate prints four hooks. At layer 60 the owner sees on the camera that the front left hook has come off the plate. The owner taps Skip objects on the Now screen, ticks "hook.stl 1 of 4" under the plate's top view, and confirms once. The Studio driver ticks the same hook in Studio's Skip Objects dialog and presses Skip. A minute later the printer's report lists the hook as skipped, and three hooks finish. Without the skip, the printer would go on laying plastic over a loose part and might tangle the head.

Every skip goes through Bambu Studio by way of the Studio driver, like pause, resume and stop ([commands through Bambu Studio](through-studio.md)). spooled never sends a command to the printer itself.

**Status.** built (as built below); Parts Skip was seen on a real print, and the driver's names for the Skip Objects dialog, its rows and its confirmation are taken from Studio's source and not yet seen · **Owns.** how the owner picks objects to skip, what the driver is told, and how a skip is judged · **Needs.** the printer connection, the Studio driver on the owner's Mac, and spooled's stored copy of the printing plate's sliced file · **Size.** medium

## Decision

The owner decided to send commands through Bambu Studio. A skip follows the same route as pause, resume and stop: the phone asks spooled, spooled asks the Studio driver, and the driver presses Studio's own controls. The printer's next status reports decide whether the skip worked.

The object list comes from spooled's own stored copy of the plate's sliced file, the copy the plate had when the print started ([stored sliced file](../records/stored-sliced-file.md)). The printer's `slice_info.config` lists each object of a plate with its `identify_id` and name. The printer's skip and its report of skipped objects both use that id. Without the stored copy the sheet says "The object list is not available for this print" and nothing is sent.

## The Studio route

Studio's Device tab shows a Parts Skip button beside Pause and Stop while a print runs. The button has no label, only that tooltip. Studio shows it only for a printer that can skip objects, and enables it once the print is past its preparation.

1. The driver presses Parts Skip. On Linux, Studio exposes it as a panel described "Parts Skip" with no action (seen 2026-12-07), so the press is a click at its centre. Studio opens a dialog titled Skip Objects. The dialog shows "Loading ..." while it downloads the plate's picture and object list from the printer. Any other window the press opens, or a Skip Objects dialog the driver does not recognise, is captured as evidence and closed with Escape, and the skip fails.
2. The loaded dialog lists every object of the plate in `identify_id` order: a tick box, then the object's name. Objects the printer already skipped are ticked and greyed. Under the list, a count reads "N /M Selected", and a Skip button sits below.
3. spooled sends the driver every object of the plate with the ids to skip. The driver checks that Studio lists the same names in the same order. Copies of one part share a name, so the place in the list is what tells them apart.
4. The driver ticks the rows at the asked places, checks that the count equals the number asked, and presses Skip.
5. Studio asks "Skipping N objects. This action cannot be undone. Continue?" with one button, Continue. The driver presses Continue only for that exact text.
6. When every object left would be ticked, Studio asks "Skipping all objects. The printing job will be stopped" instead, and sends a stop. The driver never answers that question: it closes both windows with Escape and the skip fails.

Parts Skip was seen in Studio's accessibility tree on a real print. The names of the dialog, its rows and its confirmation come from Studio's source (`PartSkipDialog.cpp` on GitHub) and have not been seen. The fake Studio in the driver's tests copies them.

## Behaviour

1. **Which button.** While a print runs or is paused, the printer card shows Skip objects beside Pause, Resume and Stop.
2. **The sheet.** Skip objects opens a sheet with the plate's top view from the sliced file, when the file has one, and a list of the plate's objects. Copies of one part read "hook.stl 1 of 4", "hook.stl 2 of 4" and so on. Objects the printer reports skipped are crossed out and cannot be ticked. A plate of one object says "Stop the print instead".
3. **One question.** The owner ticks objects and taps Skip. The sheet asks once: "Skip hook.stl 1 of 4? The printer will not print it. This cannot be undone." Keep printing them sits first.
4. **Pending.** The card shows "Skipping…" and every control is disabled until the skip settles.
5. **Confirmed.** The skip ends when a printer report lists every asked object as skipped.
6. **Timed out.** No such report within 2 minutes ends the skip with "Studio didn't get the command through" and a Retry button. The wait is longer than a pause's 20 seconds because Studio first downloads the plate's files from the printer.
7. **Every object left.** When the ticked objects are every one still printing, the sheet says "This stops the print: no object would be left. Use Stop instead" and sends nothing. spooled refuses the same skip from an assistant.
8. **Assistants.** GetPlateObjects lists the plate's objects with their ids and skipped marks. SkipObjects takes `objectIds` and returns the same command record as pause and stop. The tool's description says to skip only when the owner asked and named the objects.

## Edge cases

| Situation | What happens |
|---|---|
| The print was sent from Studio by hand and spooled holds no copy of its file | The sheet says the list is not available. Nothing is sent |
| The plate was sliced again during the print | The copy from before the print started is used, so the list matches what prints |
| A multi-plate file | Only the printing plate's objects are listed, by the plate number the printer reports. Without a number, plate 1 is used, as Studio does |
| Two designs have a plate of the printing plate's name | The list is not available |
| Studio lists other names than spooled's copy | The driver closes the dialog and the skip fails with SelectionMismatch. Nothing is skipped |
| A tick box does not take | The count disagrees, the driver closes the dialog, and the skip fails. Nothing is skipped |
| The object was already skipped at the printer or in Studio | The printer's report lists it, and the sheet shows it crossed out |
| The owner asks to skip only objects already skipped | Refused with "The printer has already skipped those objects" |
| Studio cannot download the plate's files from the printer | Studio shows "Load skipping objects information failed". The driver closes the dialog and the skip fails with the dialog's words |
| The plate was sliced without object labels | The list is not available, because the printer cannot skip its objects |
| The printer does not offer skipping, or the print is still preparing | Studio hides or greys Parts Skip, and the skip fails with the driver's reason |
| Parts Skip opens another window | The driver saves evidence, closes it with Escape and the skip fails with DialogOpen, saying whether it closed |
| Another command is pending | Refused with "Another command is still waiting for the printer" |
| The server restarts during a skip | The pending skip is settled as failed with kind ServerRestarted. The printer's own skipped list still shows what happened |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| No stored copy, or the copy cannot be read | "The object list is not available for this print" and why | Nothing |
| An id that is not on the plate, or every object left | The reason, and nothing is sent | Nothing |
| Studio is missing, busy, or shows another dialog | The driver's reason | The failed command, with Retry when retry is safe |
| Studio lists other objects or does not tick them | "Studio lists other objects than spooled's copy of the plate" or "Studio did not tick exactly the objects to skip" | The failed command and the driver's evidence |
| Parts Skip is missing or greyed | The driver's reason | The failed command |
| No report shows the skip in 2 minutes | "Studio didn't get the command through" | The failed command, with Retry |

## Alternatives

- **Developer Mode.** The printer would take a skip straight from spooled, but Developer Mode needs LAN Only Mode, which cuts off Bambu Handy and the cloud. The owner chose Studio instead.
- **Let the driver read the object list from Studio.** Studio's rows name objects but not their ids, so four identical hooks could not be told apart without spooled's copy of the file.
- **Pick from a photo of the plate.** A camera picture shows the real plate, but the printer's numbering is only in the file.

## Consequences

- The sliced file is something spooled must hold for each print, or the sheet stays empty for prints sent from Studio by hand.
- A Studio update can rename Parts Skip or the dialog. The driver then fails the skip with its reason, and the card shows it.

## Not in this feature

- Stopping the whole print: [pause, resume and stop](pause-resume-stop.md).
- Spotting a loose part by camera: [failure spotting](../eyes/failure-spotting.md).
- What a skipped object does to the record and stock: below under Open.

## How we know it works

- Driver tests against the fake Studio: four identical hooks, two skipped by their place in id order; no Parts Skip button; a greyed one; other names than spooled's; an object already skipped; an id not on the plate; a failed download; a dialog that never loads; a tick box that does not take; a confirmation that would stop the print; the Send print job dialog in the way.
- API tests: the object list from the stored copy for plate 2 with its top view and the printer's skipped marks; no stored copy; nothing printing; a skip confirmed by the printer's `s_obj` list; the 2-minute timeout; an id not on the plate; every object left; objects already skipped.
- On the real X2D, Parts Skip was seen in Studio's accessibility tree on a real print (2026-12-07). With the owner watching, still unseen and untried: the Skip Objects dialog, its rows and its confirmation, and a skip of one copy on a plate of several.

## Open

- How a skipped object reaches the record and stock. The owner decides. Until then a run with a skipped object is recorded like any other.
- Whether the grams of a skipped object come off the plate's grams. [Grams by layer](../records/grams-by-layer.md) owns that question.
- Whether the X2D takes a skip while paused, and whether it skips the support the right nozzle prints for an object. Not checked on our X2D.

## Sources

- Bambu Studio on GitHub: src/slic3r/GUI/StatusPanel.cpp (the Parts Skip button), src/slic3r/GUI/PartSkipDialog.cpp (the dialog and its confirmation), src/slic3r/GUI/DeviceManager.cpp (`skip_objects` and `s_obj`)
- spooled: apps/studio-driver/src/application/use-case/skip-objects.ts, apps/studio-driver/src/domain/services/skip-dialog.ts, apps/api/src/application/use-case/skip-objects.ts, apps/api/src/application/use-case/get-plate-objects.ts, apps/api/src/domain/services/plate-objects.ts, apps/web/src/features/now/components/skip-objects-sheet.tsx
