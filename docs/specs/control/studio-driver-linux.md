# Studio driver on Linux (ceres)

**Status.** proposal, written 2026-12-03 for the design-then-implement handoff. onesc chose ceres on 2026-12-03 21:18 and asked at 21:24 for one Bambu Studio on ceres, used only by the driver, to replace the Mac driver on minerva · **Owns.** how the driver runs on ceres, and the switch from minerva · **Needs.** sudo on ceres once (handoff 1), onesc for sign-in and for the real test print · **Size.** medium, in three ordered handoffs.

## Goal

The Studio driver runs on ceres beside its own signed-in Bambu Studio under a virtual display. spooled's server changes only STUDIO_DRIVER_URL, and Pause, Resume, Stop and the print commands work as they do with the Mac driver. The Mac driver on minerva stays installed for roll back. The contract is the five points in "A Linux version" in `apps/studio-driver/README.md`, with the one correction in decision 3.

## Evidence from ceres, 2026-12-03

- **Studio.** Flatpak `com.bambulab.BambuStudio` 2.9.2 installs per user with no sudo. It runs under Xvfb. The AppImage needs `libwebkit2gtk-4.1`, which ceres does not have (sudo to install), so the flatpak is the choice.
- **Window manager.** Without one, windows have no frames and `xdotool windowactivate` fails. openbox fixed both.
- **Screenshots.** A capture of the whole screen shows every Studio dialog black (Setup Wizard, plugin download, Login), also with a compositor. A capture of one window (`xwd -id`) shows the dialog correctly. The driver already takes screenshots per window, so this is a rule: never read the whole screen.
- **AT-SPI.** Studio's tree is on the accessibility bus. A tooltip shows as the element's description: the tabs are panels with description "Home", "Prepare", "Preview", "Device". Static text shows as labels with their text. GTK buttons, such as the file chooser's Open, take the AT-SPI "click" action, and it worked. Studio's own painted buttons have no action, and a dialog button's description can be stale: the plugin dialog's button had description "Cancel" while it showed "OK". "Slice plate" and "Print plate" are not in the tree at all.
- **Opening a file.** `--single-instance` is an invalid option in Linux Studio 2.9.2 (Studio prints its usage and exits). With "Keep only one Bambu Studio instance" on, a second flatpak process crashes on a D-Bus path assertion and the running Studio gets nothing. What worked: the Open Project file chooser (a GTK dialog), Ctrl+L, typing the path, and pressing Open over AT-SPI. The window title changed from "Untitled" to "cube". Ctrl+O sent to the Home page did not open the chooser.
- **Text recognition.** Tesseract 5.3.4 (installed) read body text at 3x scale, but missed "OK", "Keep it On", "Still turn it Off" and the "Live" badge in the fixtures. RapidOCR 3.10 (ONNX Runtime 1.32, PP-OCR models, CPU) read all of them in about 1 second an image, with a box per line. It sometimes drops a space ("Printplate", "Sync in fo"), so matching ignores spaces.
- **Sign-in.** Studio asks to install the Bambu Network Plug-in first; its "install" link worked. The Login window is a webview. `x11vnc -id <Login window>` shows it correctly, and a root view shows it black.
- **Network.** spooled runs as Swarm service `spooled-znu674` on the overlay `dokploy-network`. Its egress goes through `docker_gwbridge` (172.18.0.1/16). A throwaway container on `dokploy-network` could not reach a listener on ceres at 172.18.0.1 or 100.121.191.74 (both timed out), because ufw is on. The same container reached minerva's driver (401 without a token). The env today has STUDIO_DRIVER_URL `http://100.119.123.127:4630`.

## Decisions (proposals)

1. **Runtime.** Two systemd user units (linger is already on for onesc). `spooled-studio-session` starts one private D-Bus session bus at a fixed address under `$XDG_RUNTIME_DIR`, Xvfb on `:77` at 1920x1080x24, the AT-SPI bus launcher, openbox, and the flatpak Studio, and restarts all of them together. `spooled-studio-driver` runs the driver with `DISPLAY=:77` and that bus address, and restarts on its own. x11vnc does not run except for sign-in.
2. **Controls.** AT-SPI first: an element counts as labelled when its name or description equals the label, as `findButton` does today with title and help. Press with the AT-SPI action when the element has one, else click the centre of its extents. Painted parts (the print button, the printer name, the Camera bar, every "Bambu Studio info", "Send print job" and "Pre-print check" window) are read from a screenshot of that window with RapidOCR. Input is xdotool on `:77`. Display `:77` belongs to the driver, so it may raise windows and move the pointer.
3. **Opening a file.** The Linux backend opens the Open Project chooser, types the path, and presses Open. The README's line "on Linux also means `--single-instance`" is wrong for 2.9.2 and changes to this. The unsaved project prompt, the load dialogs and the rest of "Starting a print" stay as they are.
4. **Code.** One app, two backends. The domain, use cases, HTTP and dialog rules stay shared. `StudioLive` picks the backend by platform. The Linux backend implements the same `CuaDriver` and `TextReader` services through one long-running Python helper (system `python3-gi` for AT-SPI, a uv venv with `--system-site-packages` for RapidOCR), spoken to over JSON lines, as cua-driver is today. The helper writes its tree in cua-driver's tree format, so `parseAxTree` and `findButton` stay as they are.
5. **Sign-in.** An agent may start the session, install the plug-in and press Login/Register. Then onesc runs `x11vnc -id <Login window> -localhost -once` through an SSH tunnel and types the login and any code himself. No agent types, reads or stores his credentials. Studio keeps the session in its flatpak config, so this is once, plus again whenever Bambu expires it (`signedIn: false` in `/health`).
6. **Network and token.** The driver binds 172.18.0.1:4630 only, so the LAN and tailnet cannot reach it. One ufw rule (sudo) lets in `docker_gwbridge` traffic to 172.18.0.1 port 4630. The token is the one minerva uses, copied host to host into a 0600 env file and never printed, so the switch and the roll back change only STUDIO_DRIVER_URL.

## Acceptance criteria

1. When ceres boots, the session unit shall start Xvfb, openbox, the AT-SPI bus and Studio, and the driver unit shall answer `/health` within 2 minutes, with no one logged in.
2. When Studio or Xvfb exits, the session unit shall restart them. Until Studio is back, `GET /health` shall answer 200 with `studio: "missing"`, and `POST /commands` shall answer 503 with a reason, as the README's HTTP contract says. (Corrected 2026-12-04 in `studio-driver-linux-gaps.md`: the README wins.)
3. The driver shall answer the three endpoints with the bodies, status codes and bearer token rules in the README, so spooled's existing tests and code need no change.
4. When `/health` runs, the driver shall find Pause/Resume and Stop by name or description in AT-SPI and the Device tab by its description, never by position.
5. When a command presses a control, the driver shall wait up to 3 seconds for a "Bambu Studio info" window, read it from a per-window screenshot with RapidOCR, and answer it by the README rules. Labels match with spaces ignored and case ignored.
6. If a dialog is open before a command, then the command shall fail with the dialog's text.
7. While Studio is on the Device tab, the driver shall keep the Camera panel stopped and report `camera` as the README says.
8. When print-prepare runs, the driver shall open the file through the Open Project chooser, never start a second Studio, and find "Print plate" by text in a screenshot.
9. If the chooser does not open, or the window title does not change to the file's project within 30 seconds, then print-prepare shall fail with a reason and close the chooser.
10. The driver shall never read a screenshot of the whole screen.
11. The driver shall listen only on 172.18.0.1:4630.
12. No agent shall call Dokploy `saveEnvironment` (or any whole-environment write) on the spooled app.

## Handoffs, in order

1. **Host session (needs sudo once).** `sudo apt install openbox xdotool gir1.2-atspi-2.0 x11vnc` (x11vnc is present already) and the ufw rule. The two units, written from the probe script. Sign-in with onesc. Done when criterion 1 and 2 hold and `/health` shows `signedIn: true` and printer talos. Save AT-SPI dumps and per-window PNGs of the Device page, idle and printing if possible, as Linux fixtures.
2. **Linux backend.** The Python helper and the TypeScript adapters, the backend choice, the README correction. Done when the test plan's offline part passes on ceres and on the Mac.
3. **Live checks and switch.** The test plan's live part, then the switch below.

## Switch and roll back

1. Read the live env (Dokploy `application-one`, read only) into a 0600 file on ceres. Never paste it into chat.
2. Write the new env with only the STUDIO_DRIVER_URL line changed to `http://172.18.0.1:4630`. Show onesc a diff with every value except that URL masked.
3. onesc (or moss, with onesc's yes) edits only that line in the Dokploy UI and redeploys.
4. Check: the printer card shows controls, and the server log has no driver errors. Then stop the minerva driver with `launchctl bootout gui/$(id -u)/dev.spooled.studio-driver`, so nothing presses onesc's desktop Studio.
5. **Roll back:** load the minerva agent again with `launchctl bootstrap`, set the line back to `http://100.119.123.127:4630` the same way, and redeploy.

## Files likely to change

- `apps/studio-driver/src/studio-live.ts`, `src/infrastructure/config.ts` (backend choice; settings STUDIO_DRIVER_HOST, STUDIO_DISPLAY, STUDIO_FLATPAK_ID, STUDIO_DESKTOP_HELPER)
- New: `src/infrastructure/linux-desktop.ts`, `src/infrastructure/rapid-ocr-text-reader.ts`, `linux/helper/` (Python and its uv lock), `linux/systemd/` (two units), `fixtures/linux/`
- `src/infrastructure/studio-print-files.ts` (open through the chooser on Linux), `src/presentation/http/server.ts` (bind host)
- `apps/studio-driver/README.md` (Linux run steps, the `--single-instance` correction)
- `apps/api/src/infrastructure/printer/studio-driver.ts` and its test: "The Mac with Bambu Studio is not reachable" becomes "The Studio driver is not reachable". Also `docs/specs/control/through-studio.md`.

## Non-goals and constraints

- No change to the HTTP contract, spooled's command flow, or the dialog rules.
- No Docker image for the driver now. A Dokploy container on `dokploy-network` would need no ufw rule, but VNC sign-in, AT-SPI and flatpak in a container cost more. Revisit if the ufw rule is refused.
- Not onesc's desktop Studio. Display `:77` and its Studio serve only the driver.
- No light, fan or temperature commands.
- No agent types onesc's credentials, and no agent writes the whole spooled environment. No change to the running spooled deployment before step 3 of the switch.
- Studio auto-updates through flatpak. Turn off updates for this app (`flatpak mask --user`) and update it by hand, then run the self-check.

## Test plan

**Offline (no printer).** The shared tests run unchanged against fakes. New tests: the helper's tree conversion from saved AT-SPI dumps; RapidOCR on the Mac fixtures (light-dialog: "Keep it On", "Still turn it Off"; camera-playing: "Live"; camera-stopped: "Video Stopped.") and on the Linux fixtures; matching with spaces dropped; the chooser path in print-prepare with a fake helper. On ceres without a print: the units start after a reboot, `/health` answers, the Device tab opens by label, and Studio killed by hand comes back.

**Live, printer idle, onesc not needed.** print-prepare with a one-plate test file up to the Send print job dialog, check the mapping it reads, then print-cancel. Nothing prints.

**Live, onesc watching a small test print.** Pause, Resume, then Stop from the phone, through spooled on the new URL. The README's "Not yet verified" list still applies, plus: whether Pause and Stop carry the descriptions "Pause" and "Stop" on Linux, and whether xdotool clicks reach Studio's painted Camera button.

## Interfaces and contracts

- HTTP: unchanged; `apps/studio-driver/README.md` "HTTP" is the source.
- Helper: one process, one JSON request and one JSON answer per line. Requests: find the app, list windows (id, title, on screen, size), tree of a window in cua-driver's format, press element, click at window coordinates, press key, type text, screenshot of a window as PNG, read text from a PNG (lines with boxes and scores). Coordinates are window pixels at scale 1.
- Env on ceres: `~/.config/spooled-studio-driver/env` (0600) with STUDIO_DRIVER_TOKEN, STUDIO_DRIVER_HOST=172.18.0.1, STUDIO_DRIVER_PORT=4630, STUDIO_DISPLAY=:77.
- spooled: STUDIO_DRIVER_URL=`http://172.18.0.1:4630`, STUDIO_DRIVER_TOKEN unchanged.

## Stop condition

Stop when spooled on ceres has paused, resumed and stopped onesc's test print through the ceres driver, the minerva driver is stopped, and the roll back steps are written in the README. Stop early and report if Pause or Stop are not in AT-SPI by name or description on Linux, or if sudo for handoff 1 is refused.

## Open

- onesc: allow the sudo steps in handoff 1 (apt packages, one ufw rule)?
- onesc: reuse minerva's token (proposed), or a new one?
- Is 172.18.0.1 stable across Docker updates? It is the `docker_gwbridge` default. If it changes, the URL changes with it.
