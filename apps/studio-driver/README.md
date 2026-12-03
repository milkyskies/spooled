# Studio driver

The Studio driver presses buttons in a running, signed-in Bambu Studio on request, so spooled can pause, resume and stop a print and switch the chamber light without Developer Mode. It runs on the Mac where Studio is installed and drives Studio through [cua-driver](https://github.com/trycua/cua). cua-driver clicks through accessibility and per-process events, so Studio is never brought to the front and the real cursor never moves. Issue #132 has the design.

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

- `GET /health` runs the self-check and answers `{ studio, signedIn, printer, controls: { pause, resume, stop, lamp } }`.
- `POST /commands` with `{ kind: "pause" | "resume" | "stop" | "light", on?: boolean }` answers 202 `{ id }`. A second command while one runs gets 409 `{ reason }`. A missing Studio, or a Device tab the driver cannot open, gets 503 `{ reason }`. `on` applies only to light; leaving it out toggles the light.
- `GET /commands/:id` answers `{ state: "running" | "sent" | "failed", reason? }`.

`sent` means the click and any confirmation went through. Only the printer's own report proves the printer obeyed, and spooled waits for that report.

## Self-check

`pnpm self-check` runs the same check as `GET /health`, prints the result, and exits 1 when Studio or any control is missing. A scheduler can alert on the exit code after each Studio update and once a day. Switching the light while the printer is idle and waiting for the printer's report is spooled's half of the self-check, because only spooled reads the printer.

## How the driver finds things

Every control is found by its label, never by position, so a moved button keeps working.

- **Pause, Resume, Stop and Lamp** are labelled buttons in Studio's accessibility tree. Pause and Resume are one Studio button whose label follows the print, so `/health` reports both as found when that button shows either label. Pause fails when the button shows Resume, and Resume fails when it shows Pause.
- **The Device tab, the printer's name and the lamp's state** are drawn by Studio and absent from the accessibility tree. The driver reads them from a screenshot of Studio's window. The Device tab is the word "Device" along the top. The printer's name sits above "Status" in the Device page's side list. The lamp is on when its bulb icon above the word "Lamp" is green.
- **Confirmation dialogs** open as a separate "Bambu Studio info" window whose buttons are custom-drawn. After every press the driver waits up to 3 seconds for that window, reads its screenshot, and clicks the button that carries out the command, such as "Still turn it Off". A command word always matches. OK, Yes and Confirm match only when the dialog also offers Cancel, No or Keep it On, because a dialog with OK alone is a message, such as an error. When no button matches, the driver clicks OK, Cancel, Close or No if the dialog has one, and reports `failed` with the dialog's text. A dialog already open before a command makes the command fail with its text.

Text is read with macOS Vision through the small Swift helper in `ocr/`. Vision ships with macOS, so the Mac needs nothing from Homebrew, and Vision reads Studio's small anti-aliased interface text reliably and returns a box for every line, which the click needs. Tesseract would add a dependency and misreads small interface text more often.

cua-driver clicks in the coordinates of its own screenshots, which are scaled so the long side fits `max_image_dimension` (1568 by default). The driver reads that setting and scales the full-resolution boxes from Vision to match.

## Tests

`pnpm test` runs against saved accessibility trees and screenshots from Studio on 2026-12-03, in `fixtures/`, with a fake cua-driver. `fixtures/light-dialog.png` is the light warning Studio showed during a print. The Vision test runs only on macOS after `pnpm build:ocr`.

## Not yet verified on the real printer

- Pause, Resume and Stop have never been pressed on the real Studio, so their confirmations, if any, are unknown. The first real test is a small test print the owner starts.
- The lamp's off state: the green-bulb check was confirmed on a lit lamp only.
- Whether Pause and Stop stay in the accessibility tree while the printer is idle.
- Opening the Device tab by its text: the tab was already open on 2026-12-03, so the click was tested against a saved screenshot only.
