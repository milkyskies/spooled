# Studio driver

The Studio driver presses buttons in a running, signed-in Bambu Studio on request, so spooled can start, pause, resume and stop a print without Developer Mode. It runs only on macOS, on the Mac where Studio is installed and drives Studio through [cua-driver](https://github.com/trycua/cua). cua-driver clicks through accessibility and per-process events, so Studio is never brought to the front and the real cursor never moves. Issue #132 has the design.

## Run it

1. Install cua-driver and grant `CuaDriver.app` Accessibility and Screen Recording in System Settings → Privacy & Security.
2. Build the text recognition helper: `pnpm build:ocr` (needs Xcode's command line tools for `swiftc`).
3. Copy `.env.example` to `.env` and set `STUDIO_DRIVER_TOKEN`.
4. Start it: `pnpm start`.
5. Check it: `curl -H "Authorization: Bearer $STUDIO_DRIVER_TOKEN" localhost:4630/health`.

## Settings

| Variable                 | Meaning                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `STUDIO_DRIVER_TOKEN`    | The bearer token every request must carry. spooled holds the same value. Required. |
| `STUDIO_DRIVER_PORT`     | The HTTP port. Defaults to 4630.                                                   |
| `CUA_DRIVER_PATH`        | The cua-driver command. Defaults to `cua-driver` on `PATH`.                        |
| `STUDIO_DRIVER_OCR_PATH` | The text recognition helper. Defaults to `bin/ocr`.                                |
| `STUDIO_APP_PATH`        | Bambu Studio's app bundle. Defaults to `/Applications/BambuStudio.app`.            |

## Keep it running

`launchd/dev.spooled.studio-driver.plist` is a launchd agent that starts the driver at login and restarts it when it stops.

1. Copy the plist to `~/Library/LaunchAgents/`, replacing `__HOME__` with your home folder and `__APP__` with the absolute path of this folder.
2. Load it: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/dev.spooled.studio-driver.plist`.
3. Read its log at `~/Library/Logs/spooled-studio-driver.log`.
4. Stop it with `launchctl bootout gui/$(id -u)/dev.spooled.studio-driver`.

The agent runs in the logged-in session, because cua-driver needs the session's window server. The driver cannot answer while the Mac sleeps.

## HTTP

Every request carries `Authorization: Bearer <STUDIO_DRIVER_TOKEN>`. A missing or wrong token gets 401.

- `GET /health` runs the self-check and answers `{ studio, signedIn, printer, controls: { pause, resume, stop, print }, camera: "stopped" | "playing" | "unknown" }`.
- `POST /commands` with `{ kind: "pause" | "resume" | "stop" }` answers 202 `{ id }`. A second command while one runs gets 409 `{ reason }`. A missing Studio, or a Device tab the driver cannot open, gets 503 `{ reason }`.
- `POST /commands` with `{ kind: "print-prepare", fileUrl, plate }` downloads the sliced `.3mf` from `fileUrl`, opens it in Studio, and opens the Send print job dialog for that plate on talos. It stops there. `plate` counts from 1.
- `POST /commands` with `{ kind: "print-send", prepareId }` presses Send in that open dialog. `{ kind: "print-cancel", prepareId }` closes the dialog and sends nothing. Both get 503 when Studio is missing, and 409 like any other command.
- `GET /commands/:id` answers `{ state: "running" | "sent" | "failed", reason?, mapping?, prepareId? }`. A finished print-prepare carries `mapping: [{ filament, colourHex, slot }]` read from the dialog, with `slot` as the dialog writes it ("A2", "Ext", or "-" for a filament Studio could not map) and `colourHex` as `#rrggbb` or null, and the `prepareId` that print-send and print-cancel name.

`sent` means the click and any confirmation went through. Only the printer's own report proves the printer obeyed, and spooled waits for that report. For print-send, `sent` means Studio closed its dialog after Send, which Studio does once the job reached the printer.

A print-send or print-cancel fails with a reason when its `prepareId` is unknown, already sent or cancelled, or replaced by a newer print-prepare, or when the dialog is no longer open. While a prepared dialog is open, pause, resume and stop fail, because the dialog is modal and blocks Studio's other windows.

## Self-check

`pnpm self-check` runs the same check as `GET /health`, prints the result, and exits 1 when Studio or any control is missing or the Camera panel keeps playing. A scheduler can alert on the exit code after each Studio update and once a day. The self-check only finds controls. It never presses Pause, Resume or Stop, and never opens a file.

`print` is `found` when Studio's program is at `STUDIO_APP_PATH`, because the driver hands files to Studio through it. The print button and the Send print job dialog live on Studio's Prepare and Preview tabs, and the self-check stays on the Device tab, so a renamed print button or dialog shows up only as a failed print-prepare with its reason.

## How the driver finds things

Every control is found by its label, never by position, so a moved button keeps working.

- **Pause, Resume and Stop** are labelled buttons in Studio's accessibility tree. Pause and Resume are one Studio button whose label follows the print, so `/health` reports both as found when that button shows either label. Pause fails when the button shows Resume, and Resume fails when it shows Pause.
- **The Device tab and the printer's name** are drawn by Studio and absent from the accessibility tree. The driver reads them from a screenshot of Studio's window. The Device tab is the word "Device" along the top. The printer's name sits above "Status" in the Device page's side list.
- **Confirmation dialogs** open as a separate "Bambu Studio info" window whose buttons are custom-drawn. After every press the driver waits up to 3 seconds for that window, reads its screenshot, and clicks the button that carries out the command. A command word, such as "Stop", always matches. OK, Yes and Confirm match only when the dialog also offers Cancel, No or Keep it On, because a dialog with OK alone is a message, such as an error. When no button matches, the driver clicks OK, Cancel, Close, No or Keep it On if the dialog has one, and reports `failed` with the dialog's text. A dialog already open before a command makes the command fail with its text.

## Starting a print

1. **Start clean.** print-prepare fails when Studio already shows the Send print job dialog or any other dialog, and reads that dialog's text into the reason.
2. **Check the plate.** The driver downloads the file with no key and lists the plates that carry G-code (`Metadata/plate_<n>.gcode`). Studio selects the first sliced plate when it loads a file, and its plate picker is drawn on the 3D canvas, out of reach. So `plate` must be the file's first sliced plate. Any other plate fails with a reason before Studio is touched. A file exported with "Export plate sliced file" holds one sliced plate.
3. **Leave the Prepare tab.** The print button is in the accessibility tree only on the Prepare and Preview tabs. When it shows, the driver clicks the Device tab first, so the button appearing later means Studio loaded the new file.
4. **Open the file.** The driver runs `BambuStudio --single-instance <file>`. Studio's "Keep only one Bambu Studio instance" setting is off by default, and with it off, a file opened through Finder or cua-driver's `launch_app` starts a second Studio. With `--single-instance`, the new process hands the file to the running Studio and exits. Studio replaces the open project with the file.
5. **Answer load dialogs.** "Bambu Studio - Save" asks about the open project's unsaved changes. The driver presses Cancel and fails, so the owner's work is never thrown away. "Customized Preset" and "Modified G-codes" are notes, and the driver presses OK. Any other dialog fails the command with its text, after the driver closes it with OK, Cancel, Close or No.
6. **Press Print plate.** Studio switches to Preview after loading, with its print button labelled "Print plate". The button's drop-down can relabel it ("Send" saves to the printer's storage instead), so any other label fails with a reason.
7. **Read the dialog.** The Send print job window opens on screen. Its controls are painted by Studio, so the driver reads its screenshot. It waits until "Synchronizing device information" and "Connecting to server" are gone, the printer box shows talos, and the filament boxes show. Each box has the filament's type on its colour and the slot under it. The colour is the box's most common pixel colour. When the dialog never gets there, the driver closes it with Escape and fails with what it shows.
8. **Send.** print-send reads the dialog again. It fails without pressing when the dialog no longer shows talos, when a blocking status shows (such as "The printer is busy on other print job" or "Not all filaments used in slicing are mapped"), or when Send is grey instead of Studio's green. Otherwise it clicks Send. A "Pre-print check" window means Studio has a warning the owner has not seen, so the driver presses its Cancel and fails with the warning, and the dialog stays open for print-cancel. "Failed to send the print job" fails the command. A closed dialog is `sent`. Studio then jumps to the Device tab, and the driver stops the Camera panel there.
9. **Cancel.** print-cancel sends Escape to Studio, which closes the modal dialog through the same handler as its close box.

## The Camera panel

Studio's Device tab has a Camera panel that plays the printer's camera. While it plays, the printer answers spooled's own camera busy. The driver keeps Studio on the Device tab, so it keeps the panel stopped: the self-check and every command look at the panel and stop it when it plays.

- **Playing** shows a "Live" badge on the video. **Stopped** shows "Video Stopped." in the bar under the video. Anything else reads as `unknown`, as does a window that is minimised or hidden, because a screenshot needs it on screen.
- The play and stop button is an unlabelled round icon at the left end of that bar, absent from the accessibility tree. The driver finds it in the screenshot between the "Camera" title and the "Printing Progress" title below: the leftmost roughly square shape about one line of text tall that stands out from the bar, in the light theme or the dark one.

Text is read with macOS Vision through the small Swift helper in `ocr/`. Vision ships with macOS, so the Mac needs nothing from Homebrew, and Vision reads Studio's small anti-aliased interface text reliably and returns a box for every line, which the click needs. Tesseract would add a dependency and misreads small interface text more often.

cua-driver clicks in the coordinates of its own screenshots, which are scaled so the long side fits `max_image_dimension` (1568 by default). The driver reads that setting and scales the full-resolution boxes from Vision to match.

## Tests

`pnpm test` runs against saved accessibility trees and screenshots from Studio on 2026-12-03, in `fixtures/`, with a fake cua-driver. The print tests use screenshots of the Send print job dialog built in `src/test-support/print-dialogs.ts` from Studio's source (`SelectMachine.cpp`, `AmsMappingPopup.cpp`, `PrePrintChecker.cpp`), because Studio keeps that window hidden between prints, where it has no accessibility tree and screenshots blank. `fixtures/light-dialog.png` is the light warning Studio showed during a print, the only "Bambu Studio info" dialog seen so far; the tests use it for the generic dialog handling. `fixtures/camera-playing.png` and `camera-stopped.png` are the Device page in the dark theme, with the video blanked out apart from its Live badge. The Vision test runs only on macOS after `pnpm build:ocr`.

## Not yet verified on the real printer

- Pause, Resume and Stop have never been pressed on the real Studio, so their confirmations, if any, are unknown. The first real test is a small test print the owner starts.
- The driver's own camera stop: the stop button was clicked at the point the driver computes on 2026-12-03 and the panel stopped, but the driver's code has only found that point in saved screenshots, because the panel was already stopped afterwards.
- How soon Studio restarts the Camera panel by itself. It stayed stopped on the Device tab for the 5 minutes watched.
- Whether Pause and Stop stay in the accessibility tree while the printer is idle.
- Opening the Device tab by its text: the tab was already open on 2026-12-03, so the click was tested against a saved screenshot only.
- **Every step of starting a print is UNVERIFIED.** Nothing has opened a file, pressed Print plate, or pressed Send in the real Studio. The steps come from Studio's source and from read-only snapshots. The first real send runs with the owner watching. These are the parts most likely to need a fix:
  - Whether `BambuStudio --single-instance <file>` hands the file to the running Studio and exits, and whether Studio raises its window when it does.
  - Whether the Send print job dialog's painted text and the filament boxes read cleanly through Vision, and how an X2D's two nozzles lay out the boxes.
  - Whether Escape, posted to Studio while it is in the background, reaches the dialog.
  - Whether Studio closes the dialog after a failed send as well as after a good one.

## A Linux version

The production driver will run on ceres, which is Linux, under a virtual display. This app stays macOS-only, because it depends on cua-driver and Vision. A Linux version must match it in five things:

1. **The contract.** The three endpoints above with the same bodies, status codes and bearer token, so spooled cannot tell the two apart.
2. **Controls by label.** Pause, Resume and Stop are found by their labels in the accessibility tree (AT-SPI on Linux), never by position. Pause and Resume are one button whose label follows the print, and both report found when it shows either label.
3. **The dialog handling.** After a press, a "Bambu Studio info" window is read from its screenshot and answered by the rules in "How the driver finds things": the command's own word always, OK, Yes or Confirm only beside a way out, otherwise close it with its way out and fail with its text. An already open dialog fails the command.
4. **The Camera panel kept stopped.** Read its state from "Live" and "Video Stopped.", stop it when it plays, and report `camera` in `GET /health`.
5. **Starting a print.** print-prepare, print-send and print-cancel with the same bodies, results and failure reasons. The Linux version must hand the file to the running Studio and never start a second one, which on Linux also means `--single-instance`. It must take only the file's first sliced plate, start from the Device tab, cancel the unsaved project prompt and fail, press only a print button labelled "Print plate", wait for the dialog to show talos and the filament boxes, and give each filament its slot as the dialog writes it with its colour as `#rrggbb`. It must never confirm a "Pre-print check", and it must count a send as `sent` only when the dialog closes. Studio draws the dialog itself, so the Linux version reads it from screenshots too.
