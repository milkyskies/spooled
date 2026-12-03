# Studio driver

The Studio driver presses buttons in a running, signed-in Bambu Studio on request, so spooled can pause, resume and stop a print without Developer Mode. It runs only on macOS, on the Mac where Studio is installed and drives Studio through [cua-driver](https://github.com/trycua/cua). cua-driver clicks through accessibility and per-process events, so Studio is never brought to the front and the real cursor never moves. Issue #132 has the design.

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

## Keep it running

`launchd/dev.spooled.studio-driver.plist` is a launchd agent that starts the driver at login and restarts it when it stops.

1. Copy the plist to `~/Library/LaunchAgents/`, replacing `__HOME__` with your home folder and `__APP__` with the absolute path of this folder.
2. Load it: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/dev.spooled.studio-driver.plist`.
3. Read its log at `~/Library/Logs/spooled-studio-driver.log`.
4. Stop it with `launchctl bootout gui/$(id -u)/dev.spooled.studio-driver`.

The agent runs in the logged-in session, because cua-driver needs the session's window server. The driver cannot answer while the Mac sleeps.

## HTTP

Every request carries `Authorization: Bearer <STUDIO_DRIVER_TOKEN>`. A missing or wrong token gets 401.

- `GET /health` runs the self-check and answers `{ studio, signedIn, printer, controls: { pause, resume, stop }, camera: "stopped" | "playing" | "unknown" }`.
- `POST /commands` with `{ kind: "pause" | "resume" | "stop" }` answers 202 `{ id }`. A second command while one runs gets 409 `{ reason }`. A missing Studio, or a Device tab the driver cannot open, gets 503 `{ reason }`.
- `GET /commands/:id` answers `{ state: "running" | "sent" | "failed", reason? }`.

`sent` means the click and any confirmation went through. Only the printer's own report proves the printer obeyed, and spooled waits for that report.

## Self-check

`pnpm self-check` runs the same check as `GET /health`, prints the result, and exits 1 when Studio or any control is missing or the Camera panel keeps playing. A scheduler can alert on the exit code after each Studio update and once a day. The self-check only finds controls. It never presses Pause, Resume or Stop.

## How the driver finds things

Every control is found by its label, never by position, so a moved button keeps working.

- **Pause, Resume and Stop** are labelled buttons in Studio's accessibility tree. Pause and Resume are one Studio button whose label follows the print, so `/health` reports both as found when that button shows either label. Pause fails when the button shows Resume, and Resume fails when it shows Pause.
- **The Device tab and the printer's name** are drawn by Studio and absent from the accessibility tree. The driver reads them from a screenshot of Studio's window. The Device tab is the word "Device" along the top. The printer's name sits above "Status" in the Device page's side list.
- **Confirmation dialogs** open as a separate "Bambu Studio info" window whose buttons are custom-drawn. After every press the driver waits up to 3 seconds for that window, reads its screenshot, and clicks the button that carries out the command. A command word, such as "Stop", always matches. OK, Yes and Confirm match only when the dialog also offers Cancel, No or Keep it On, because a dialog with OK alone is a message, such as an error. When no button matches, the driver clicks OK, Cancel, Close, No or Keep it On if the dialog has one, and reports `failed` with the dialog's text. A dialog already open before a command makes the command fail with its text.

## The Camera panel

Studio's Device tab has a Camera panel that plays the printer's camera. While it plays, the printer answers spooled's own camera busy. The driver keeps Studio on the Device tab, so it keeps the panel stopped: the self-check and every command look at the panel and stop it when it plays.

- **Playing** shows a "Live" badge on the video. **Stopped** shows "Video Stopped." in the bar under the video. Anything else reads as `unknown`, as does a window that is minimised or hidden, because a screenshot needs it on screen.
- The play and stop button is an unlabelled round icon at the left end of that bar, absent from the accessibility tree. The driver finds it in the screenshot between the "Camera" title and the "Printing Progress" title below: the leftmost roughly square shape about one line of text tall that stands out from the bar, in the light theme or the dark one.

Text is read with macOS Vision through the small Swift helper in `ocr/`. Vision ships with macOS, so the Mac needs nothing from Homebrew, and Vision reads Studio's small anti-aliased interface text reliably and returns a box for every line, which the click needs. Tesseract would add a dependency and misreads small interface text more often.

cua-driver clicks in the coordinates of its own screenshots, which are scaled so the long side fits `max_image_dimension` (1568 by default). The driver reads that setting and scales the full-resolution boxes from Vision to match.

## Tests

`pnpm test` runs against saved accessibility trees and screenshots from Studio on 2026-12-03, in `fixtures/`, with a fake cua-driver. `fixtures/light-dialog.png` is the light warning Studio showed during a print, the only "Bambu Studio info" dialog seen so far; the tests use it for the generic dialog handling. `fixtures/camera-playing.png` and `camera-stopped.png` are the Device page in the dark theme, with the video blanked out apart from its Live badge. The Vision test runs only on macOS after `pnpm build:ocr`.

## Not yet verified on the real printer

- Pause, Resume and Stop have never been pressed on the real Studio, so their confirmations, if any, are unknown. The first real test is a small test print the owner starts.
- The driver's own camera stop: the stop button was clicked at the point the driver computes on 2026-12-03 and the panel stopped, but the driver's code has only found that point in saved screenshots, because the panel was already stopped afterwards.
- How soon Studio restarts the Camera panel by itself. It stayed stopped on the Device tab for the 5 minutes watched.
- Whether Pause and Stop stay in the accessibility tree while the printer is idle.
- Opening the Device tab by its text: the tab was already open on 2026-12-03, so the click was tested against a saved screenshot only.

## A Linux version

The production driver will run on ceres, which is Linux, under a virtual display. This app stays macOS-only, because it depends on cua-driver and Vision. A Linux version must match it in four things:

1. **The contract.** The three endpoints above with the same bodies, status codes and bearer token, so spooled cannot tell the two apart.
2. **Controls by label.** Pause, Resume and Stop are found by their labels in the accessibility tree (AT-SPI on Linux), never by position. Pause and Resume are one button whose label follows the print, and both report found when it shows either label.
3. **The dialog handling.** After a press, a "Bambu Studio info" window is read from its screenshot and answered by the rules in "How the driver finds things": the command's own word always, OK, Yes or Confirm only beside a way out, otherwise close it with its way out and fail with its text. An already open dialog fails the command.
4. **The Camera panel kept stopped.** Read its state from "Live" and "Video Stopped.", stop it when it plays, and report `camera` in `GET /health`.
