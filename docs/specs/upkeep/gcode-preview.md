# Preview of a sliced plate

G-code is the list of moves a printer follows, and a sliced plate carries one. A preview draws those moves layer by layer, coloured by what each move does: outer wall, infill, support, bridge. Bambu Studio shows this in its Preview tab. The owner looks at it today before each print, because the slicing script in the fab repository can open the finished plate in Studio.

With this feature, spooled shows a plate's preview on its own screens. Example: the owner is at work, taps the running hook coupon plate, drags a slider to layer 40 and sees where the supports sit. A second use fits our printer well. The printer reports the layer it is on, so the preview can mark that layer on the model.

Bambuddy has this as a viewer in the browser. It reads the G-code in the page, draws it with the same drawing code Orca Slicer uses, colours by move type or by filament, and offers a layer slider. It also draws a picture of each plate when the slicer leaves none. Bambu Studio and Orca Slicer, run without a window, skip the plate picture, which Bambuddy's source explains.

Today spooled keeps no sliced file at all. The slicing script stores the finished plate on the Mac and sends spooled the print time, grams, nozzle size, build plate and temperatures. A print from Studio goes to the X2D's internal memory, which nothing outside can read, so spooled cannot fetch it from the printer either.

**Status.** an owner-uploaded preview picture of a plate version is built. The picture drawn from the file, the layer viewer and the current-layer marker are not built, because spooled stores no sliced file and the marker needs the printer connection · **Owns.** what spooled shows of a plate's layers and moves · **Needs.** [stored sliced file](../records/stored-sliced-file.md), so the server holds the plate's file. The current-layer marker also needs the printer connection · **Size.** small for the plate's picture, large for the layer viewer

## Decision

Proposal in two steps. The first is worth building with the stored file. The second is optional and the owner decides.

1. **The plate's picture and facts.** The plate's page shows a rendered picture of the plate, its parts by name, and the size of each. The picture is what Bambuddy draws when the slicer left none: a view from the 3D model, not from the G-code. This answers "which parts are on this plate and how are they laid out" without opening Studio.
2. **The layer viewer.** The owner drags through layers on the phone or the desktop. It colours by move type, by filament in each spool's own colour, or by nozzle, and draws the current layer of a running print in a marked colour. The G-code is read in the browser, as Bambuddy does, because the server only has to store the file and hand it out.

Reason for not building step 2 first: the owner already previews in Studio on the Mac while slicing, and the preview answers "is this slice right?", which is asked at the desk. A phone preview answers "where is the print now?", and the camera ([camera](../eyes/camera.md)) answers that better. The one thing only a layer viewer shows is the inside of a part: where supports and infill sit. Whether the owner wants that on a phone is a question for the owner.

No step moves, heats or starts the printer. The preview reads a file.

## Behaviour

1. A plate's page shows "Preview". If the file is missing, it says "No sliced file stored for this plate" and the plate's numbers are shown as before.
2. The owner taps "Preview". Step 1 shows the picture and part list. Step 2 loads the G-code with a progress bar, then draws it.
3. A slider sets the layer, and two handles show a range of layers. A switch picks the colouring. A running print shows "Now: layer 41 of 112", drawn in its own colour, only while the plate on the printer is this plate.
4. A plate whose slice is out of date, as the slicing script's report tells spooled, shows a red "Out of date" and the date of the slice. The preview still opens. It shows what was sliced, not what would be sliced now.

## Edge cases

| Situation | What happens |
|---|---|
| The plate has no stored file | No preview. The plate's page says why. spooled does not guess a picture from the numbers |
| The slice is out of date | The preview opens with "Out of date" on top, because showing it with no warning would mislead |
| The file holds several plates | The viewer shows the plate the page is about. Bambuddy once picked the first plate in the file, which was routinely plate 2, so spooled always picks by the plate's number |
| The file is a zip holding the G-code, not plain G-code | spooled opens the zip and gives the viewer the G-code text only. Bambuddy once handed the raw zip bytes to the viewer and got a blank page |
| The G-code is very large | A plate of several hours is tens of megabytes of text. Not measured here. The viewer reads it in a background thread and shows progress. On a phone it may refuse past a size limit and say so. The limit is for testing to set |
| The phone runs out of memory | The viewer stops with "This plate is too large for this device" and offers the plate's picture instead |
| Two nozzles | Moves of the right nozzle, which prints supports, are coloured apart from the left nozzle's. Not seen on our X2D whether the file names the nozzle on each move |
| Purge tower | Drawn in a muted colour and counted apart. A support filament adds one on every layer, as the notes on plates say |
| A print started from Studio, whose file spooled never saw | The current-layer marker is off, and the card says "plate not stored" |
| A printer's layer count differs from the file's | The marker is hidden when the printer's total differs from the file's. A leftover count from the last print can show for a moment after a start. Bambuddy had to ignore it |
| The server restarts or the connection is lost while viewing | The viewer keeps what it has. The "Now" marker greys out with its age |
| Two phones | Each loads and draws on its own. The server hands out the file twice |
| The file is replaced by a new slice while it is open | The open viewer keeps the old copy. A bar says "A newer slice exists. Reload" |
| An assistant wants the plate's contents | Not part of this feature |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The file cannot be read | "This sliced file cannot be opened" | The plate's numbers |
| The picture cannot be drawn | The part list without a picture | The list |
| The G-code has no layer markers | "This G-code has no layers to show" | The picture |
| The file is fetched without the key | The page gets a refusal and asks for the key | Nothing. Pictures and files need the key, as today's pictures do, so the page fetches them as data and lets go of each one after use |

## Alternatives

- **Do not build it.** Studio previews on the Mac already. Cheapest, and the owner sees nothing on the phone.
- **Draw the preview on the server and send pictures.** Light on the phone, heavy on the server, and the slider needs a round trip to each layer.
- **Only the plate picture.** Step 1 alone.

## Consequences

- The server stores sliced files. That costs disk, and the file is the asset worth backing up.
- A new viewer brings a drawing library to the page, which adds to the size of the first load.
- The current-layer marker connects the file to the live printer, so the two must name the same plate.

## Not in this feature

- Storing the file: [stored sliced file](../records/stored-sliced-file.md).
- Slicing from the phone: [phone slicing](phone-slicing.md).
- Starting the print: [start print](../control/start-print.md).
- Spotting a failure from the camera: [failure spotting](../eyes/failure-spotting.md).

## How we know it works

- The preview of a stored two-colour plate matches Studio's own preview at three layers.
- A stale plate shows "Out of date".
- A plate of several hours opens on the owner's phone in a reasonable time. What counts as reasonable is for the owner to say.
- A running print's marker follows the printer's layer.
- On the real X2D: print a stored plate and compare the marker with the printer's screen.

## Open

- Does the owner want the layer viewer, or only the plate picture? The owner decides.
- How large is a typical plate's G-code, and how does the phone cope? Not measured.
- Does the slicing script's finished file hold a plate picture today? Not checked.

## Sources

- Bambuddy: frontend/src/components/GcodeToolpathViewer.tsx, backend/app/services/plate_thumbnail.py, backend/app/api/routes/archives.py (the G-code route), CHANGELOG entries for #1709, #3126, #2887
- spooled: docs/frontend.md, apps/api/src/infrastructure/printer/slice-info.ts, apps/api/src/domain/models/plate-slice.ts
- fab repository: tools/print/plate.py, docs/making/plates.md
