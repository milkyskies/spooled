# Studio driver

The Studio driver presses buttons in a running, signed-in Bambu Studio on request, so spooled can start, pause, resume and stop a print, skip objects, and change the speed and the heaters, without Developer Mode. It has two backends, picked by the platform it runs on. On macOS it drives the desktop Studio through [cua-driver](https://github.com/trycua/cua), which clicks through accessibility and per-process events, so Studio is never brought to the front and the real cursor never moves. On Linux (ceres) it drives its own flatpak Studio on the virtual display `:77`, described in "The Linux backend" below and in `linux/README.md`. Issue #132 has the design; `docs/specs/control/studio-driver-linux.md` has the Linux design.

## Run it (macOS)

1. Install cua-driver and grant `CuaDriver.app` Accessibility and Screen Recording in System Settings → Privacy & Security.
2. Build the text recognition helper: `pnpm build:ocr` (needs Xcode's command line tools for `swiftc`).
3. Copy `.env.example` to `.env` and set `STUDIO_DRIVER_TOKEN`.
4. Start it: `pnpm start`.
5. Check it: `curl -H "Authorization: Bearer $STUDIO_DRIVER_TOKEN" localhost:4630/health`.

## Settings

| Variable                    | Meaning                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STUDIO_DRIVER_TOKEN`       | The bearer token every request must carry. spooled holds the same value. Required.                                                                                                                 |
| `STUDIO_DRIVER_PORT`        | The HTTP port. Defaults to 4630.                                                                                                                                                                   |
| `CUA_DRIVER_PATH`           | The cua-driver command. Defaults to `cua-driver` on `PATH`.                                                                                                                                        |
| `STUDIO_DRIVER_OCR_PATH`    | The text recognition helper. Defaults to `bin/ocr`.                                                                                                                                                |
| `STUDIO_APP_PATH`           | Bambu Studio's app bundle. Defaults to `/Applications/BambuStudio.app`.                                                                                                                            |
| `STUDIO_DRIVER_HOST`        | The address the driver listens on. Unset: every interface on macOS, 127.0.0.1 on Linux. ceres sets 172.18.0.1.                                                                                     |
| `STUDIO_DISPLAY`            | Linux: the X display Studio runs on. Defaults to `:77`.                                                                                                                                            |
| `STUDIO_FLATPAK_ID`         | Linux: Studio's flatpak. Defaults to `com.bambulab.BambuStudio`.                                                                                                                                   |
| `STUDIO_DESKTOP_HELPER`     | Linux: the helper script. Defaults to `linux/helper/studio_desktop.py`, run with the `.venv` beside it.                                                                                            |
| `STUDIO_DRIVER_PRINTS_PATH` | Where downloaded sliced files wait for Studio. Defaults to the temp folder on macOS and `~/.cache/spooled-studio-driver/prints` on Linux, because the flatpak Studio cannot see the host's `/tmp`. |
| `ERROR_INBOX_URL`           | moss-gateway's error inbox, `http://<ceres tailnet address>:8791/errors`. Every failed command is reported there once.                                                                             |
| `ERROR_INBOX_TOKEN`         | The inbox's secret for `spooled`. With this or the address unset, nothing is sent.                                                                                                                 |

## Keep it running

`launchd/dev.spooled.studio-driver.plist` is a launchd agent that starts the driver at login and restarts it when it stops.

1. Copy the plist to `~/Library/LaunchAgents/`, replacing `__HOME__` with your home folder and `__APP__` with the absolute path of this folder.
2. Load it: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/dev.spooled.studio-driver.plist`.
3. Read its log at `~/Library/Logs/spooled-studio-driver.log`.
4. Stop it with `launchctl bootout gui/$(id -u)/dev.spooled.studio-driver`.

The agent runs in the logged-in session, because cua-driver needs the session's window server. The driver cannot answer while the Mac sleeps.

### Permissions under launchd

macOS checks Accessibility and Screen Recording against the program that started a process. From a terminal that is the terminal app, which usually holds both grants. Under the launchd agent it is `bun`, which holds neither, so a driver that works from a terminal can see no Studio windows at all under launchd.

- cua-driver: the driver starts cua-driver's daemon with `open -n -g -a CuaDriver --args serve` before its first call, and again whenever `cua-driver status` says the daemon is gone. The daemon runs as `CuaDriver.app`, so the grants from step 1 of "Run it" apply and bun needs none for cua-driver.
- System Events: the preset menus and the preset manager's checkboxes go through `osascript` and System Events, which macOS charges to `bun`. Grant `bun` Accessibility once:
  1. Open System Settings → Privacy & Security → Accessibility.
  2. Click +, press Command-Shift-G, and enter the path of `bun`, such as `~/.bun/bin/bun`. Click Open.
  3. Switch `bun` on.
  4. The first preset command may ask on the Mac's screen to let `bun` control System Events. Click Allow. If it was refused before, switch on System Events under System Settings → Privacy & Security → Automation → bun.

A missing grant fails with `PermissionMissing`. Its `message` names the program and the permission, and its `fix` gives the click path above. `GET /health` reports it in `failure` and the log records it.

## HTTP

Every request carries `Authorization: Bearer <STUDIO_DRIVER_TOKEN>`. A missing or wrong token gets 401.

- `GET /health` runs the self-check and answers `{ studio, signedIn, printer, controls: { pause, resume, stop, print, presets, slots, load, unload, speed, temperatures }, camera: "stopped" | "playing" | "unknown", failure }`. `failure` is null when every step of the check worked. Otherwise it is the failure below that stopped the check, such as `PermissionMissing` or a Device tab the driver could not open, and `signedIn: false` then means unknown, not signed out. The driver logs the same failure. The check waits at most 3 seconds for a running command to let go of Studio. After that it answers at once with `studio: "unknown"` and a `Busy` failure. A check that runs longer than 30 seconds answers `studio: "unknown"` with a `NotConfirmed` failure.
- `POST /commands` with `{ kind: "pause" | "resume" | "stop" }` answers 202 `{ id }`. A second command while one runs gets 409 `{ reason }`. A missing Studio, or a Device tab the driver cannot open, gets 503 `{ reason }`.
- `POST /commands` with `{ kind: "speed", level: "silent" | "standard" | "sport" | "ludicrous" }` or `{ kind: "temperature", heater: "left-nozzle" | "right-nozzle" | "bed" | "chamber", targetC }` changes that setting on the Device tab, with the same 202, 409 and 503 answers. `targetC` is a whole number from 0 to 300, 0 for off. "Device tab settings" below has the steps.
- `POST /commands` with `{ kind: "print-prepare", fileUrl, plate }` downloads the sliced `.3mf` from `fileUrl`, opens it in Studio, and opens the Send print job dialog for that plate on talos. It stops there. `plate` counts from 1.
- `POST /commands` with `{ kind: "print-send", prepareId }` presses Send in that open dialog. `{ kind: "print-cancel", prepareId }` closes the dialog and sends nothing. Both get 503 when Studio is missing, and 409 like any other command.
- `POST /commands` with `{ kind: "presets-import", fileUrl }`, `{ kind: "presets-delete", names }` or `{ kind: "slot-set", slot, preset }` runs the preset and slot commands below, with the same 202, 409 and 503 answers.
- `POST /commands` with `{ kind: "slot-load" | "slot-unload", slot }` loads or unloads one slot from the Device tab, described in "slot-load and slot-unload" below, with the same 202, 409 and 503 answers.
- `POST /commands` with `{ kind: "skip-objects", objectIds, objects: [{ id, name }] }` skips objects of the running print. `objects` is every object of the printing plate from the sliced file's `slice_info.config`, with `id` its `identify_id`, and `objectIds` are the ones to skip. The driver presses the Device tab's Parts Skip button, waits for the Skip Objects dialog to load the plate from the printer, and checks that the dialog lists the same names in `id` order, since copies of one part share a name. It ticks the rows at the asked places, checks the selected count, presses Skip and answers "Skipping N objects." with Continue. A confirmation that says anything else, such as "Skipping all objects.", which would stop the print, is closed with Escape and nothing is sent. The element names come from Studio's source (`StatusPanel.cpp`, `PartSkipDialog.cpp`) and are UNVERIFIED: no print with several objects ran while the driver learned the skip.
- `GET /presets/user` answers the user filament presets Studio holds, each `{ name, filamentId }`, read from Studio's user folder. spooled finds the left-over presets in this list.
- `POST /presets/compare` with `{ presets: [{ name, settings }] }` answers `{ missing, differing: [{ name, keys }] }`: the presets Studio's user folder lacks, and the settings it holds otherwise, judged the way an import is checked. It reads files only, so it runs beside a command. spooled compares before each automatic import.
- `GET /presets/system?name=` answers one of Studio's system presets with its parents merged in, `{ version, settings }`, or 404. spooled builds its presets on top of these.
- `GET /commands/:id` answers `{ state: "running" | "sent" | "failed", error?, mapping?, prepareId? }`. A failed command carries `error`, described in "Failures" below. A finished print-prepare carries `mapping: [{ filament, colourHex, slot }]` read from the dialog, with `slot` as the dialog writes it ("A2", "Ext", or "-" for a filament Studio could not map) and `colourHex` as `#rrggbb` or null, and the `prepareId` that print-send and print-cancel name.

`sent` means the click and any confirmation went through. Only the printer's own report proves the printer obeyed, and spooled waits for that report. For print-send, `sent` means Studio closed its dialog after Send, which Studio does once the job reached the printer.

A print-send or print-cancel fails when its `prepareId` is unknown, already sent or cancelled, or replaced by a newer print-prepare, or when the dialog is no longer open. While a prepared dialog is open, pause, resume and stop fail, because the dialog is modal and blocks Studio's other windows.

## Failures

Every failed command answers `{ state: "failed", error: { kind, message, retry, fix?, detail? } }`. spooled passes the same object on through its HTTP API, its MCP tools and the printer card, and stores each one in its failure log (`GET /api/failures`, MCP `ListFailures`), next to the failures from the rest of spooled.

- `message` says what happened, in words for the owner.
- `retry` is `safe` when sending the same command again cannot double its effect, `after-fix` when it fails again until someone does what `fix` says, and `never` when repeating it is wrong, such as a send that may already have reached the printer.
- `fix` says what the owner or an agent should do first.
- `detail` holds named facts as text: a dialog's words, the asked and ticked presets, cua-driver's output, and the paths of the evidence saved below.

| kind                | retry     | When                                                                                                                                                                       |
| ------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `StudioMissing`     | after-fix | Studio is not running or shows no main window.                                                                                                                             |
| `Busy`              | safe      | Another command holds Studio.                                                                                                                                              |
| `DialogOpen`        | after-fix | Studio shows a dialog the driver did not open or cannot answer. `detail.dialog` has its text.                                                                              |
| `ControlMissing`    | never     | A control the driver looks for is not where it expects. Studio may have changed, or the driver's finder is wrong. The fix asks for the evidence folder and the self-check. |
| `SelectionMismatch` | after-fix | Batch Preset Management ticked other presets than the command named. Nothing was deleted.                                                                                  |
| `NotConfirmed`      | safe      | The driver pressed what it should, but Studio never showed the result in time. spooled reports it as `never` for print-send until it has read the printer again.           |
| `PrinterRefused`    | after-fix | Studio or the printer said no: a busy printer, a grey Send, a pre-print warning.                                                                                           |
| `BadRequest`        | after-fix | The command cannot work as asked, such as a preset Studio does not hold.                                                                                                   |
| `FileUnavailable`   | safe      | The file the command names could not be downloaded or read.                                                                                                                |
| `DriverCrashed`     | never     | cua-driver failed or the driver hit a bug. `detail` holds the output or the defect.                                                                                        |
| `PermissionMissing` | after-fix | macOS refused CuaDriver or `bun` a privacy permission. `fix` names the app and the System Settings pane; "Permissions under launchd" has the clicks.                       |

spooled adds two kinds of its own: `DriverUnreachable` (safe) when it cannot reach the driver, and `SlotsDiffer` when Studio's slots for a print differ from spooled's. An answer spooled cannot decode becomes `DriverCrashed` with the raw body in `detail`.

### Studio's accessibility loses its windows

On 2026-12-04 the Mac's screen locked while Studio was open, and the driver broke in two ways. Studio's accessibility answered every window as the application itself, so the evidence tree shows `AXApplication "Bambu Studio"` nested in itself about 25 times with only menu bars and no `AXWindow`, and slot-set and the self-check failed with "Studio did not open the Device tab". Clicks posted to Studio, and even real mouse clicks, went nowhere; key presses such as Escape still reached it. The Device tab looked normal in the screenshot.

The driver now checks the lock first and fails as `StudioMissing`, "The Mac's screen is locked", with the fix to unlock it. If the tree lists no window while the screen is unlocked, it fails as `StudioMissing`, "Studio's accessibility lists none of its windows", and quitting Studio and opening it again clears that state. Whether unlocking alone brings Studio's windows back is UNVERIFIED.

### A hung helper process

On 2026-12-04 the driver twice stopped answering `/health` until `launchctl kickstart -k` restarted it, once from 13:56 to 14:05 and once from 15:14 to 15:16. Each time a helper process the driver started most likely never exited: a `cua-driver status` was still running after the restart, and which helper hung first is not in the log. The driver waited for every helper with no limit, and stopping one sent SIGTERM and then waited for it to exit, also with no limit. The stuck helper held the Studio lock, so a slot-set that passed its 30 second limit never finished, and every health check queued behind it until the caller gave up.

Every helper now has a limit: 20 seconds for a cua-driver call, 5 seconds for `cua-driver status`, 15 for a System Events script, 20 for text recognition and 60 for a download. A helper past its limit fails as `DriverCrashed` (or `FileUnavailable` for a download), and the driver sends SIGTERM, then SIGKILL a second later, without waiting for the process to exit. A command that the caller abandons before the driver accepts it frees the command slot.

On every failure the driver saves a screenshot and the accessibility tree of each Studio window on screen into a folder under `STUDIO_DRIVER_EVIDENCE_PATH` (default `~/Library/Logs/spooled-studio-driver-evidence`), and names the files in `detail`. It keeps the last 50 folders.

## Filament presets

spooled builds a `.bbsflmt`, a zip of preset JSON files, from the studio filaments it lists, each on top of its Studio system preset. The driver reads Studio's preset folders directly: user presets in `~/Library/Application Support/BambuStudio/user/<user id>/filament/base/`, system presets in `.../system/BBL/`.

### presets-import

1. **Download.** The driver saves the bundle from `fileUrl` and reads the presets inside.
2. **Open the panel.** It presses File > Import > Import Configs through System Events, which reaches Studio's closed menus without bringing Studio to the front.
3. **Pick the file.** The macOS file panel opens in a folder Studio remembers, and Cmd+Shift+G does not open its go-to sheet while Studio is in the background. So the driver copies the bundle into the folder the panel shows, chooses it by name, and removes the copy when Studio has read it. A panel showing a folder Studio's settings do not name fails as BadRequest.
4. **Answer Studio.** "Overwrite config" is answered with Yes to All, so the file's presets replace any of the same name. "Import result" is answered with OK. Any other dialog fails as DialogOpen with its text.
5. **Check the folder.** `sent` only when Studio's user folder holds every preset of the file with the file's settings. Studio rewrites values as it saves (`"10.0"` as `10`, one value as one per nozzle), and those count as the same. Otherwise NotConfirmed with the missing and differing presets in `detail`.

### presets-delete

1. **Check the names.** Every name must be a user preset Studio holds, or the command fails as BadRequest before Studio is touched. spooled refuses any name it still lists before it calls the driver.
2. **Open the manager.** File > Batch Preset Management opens "Management user presets" on its Printer presets tab. Its tabs are drawn, so the driver clicks the "Filament presets" text it reads from the screenshot.
3. **Tick exactly the names.** The window can open with presets already ticked, so the driver clears every tick first, ticks the named rows, and reads the ticks back through System Events. cua-driver's tree leaves out a checkbox's value. Group rows tick themselves when all their presets are ticked, so only rows that are presets count.
4. **Refuse any difference.** A ticked set other than `names` unticks everything, closes the window and fails as SelectionMismatch with `detail.asked` and `detail.ticked`.
5. **Delete.** The driver presses the drawn Delete. Studio asks "N Filament Preset will be deleted." in a modal over the manager. The driver presses Cancel and fails as SelectionMismatch when N is not the number of names. Otherwise it presses Delete, and presses again only while the dialog stays open: on 2026-12-03 it ignored the first posted click and took the second.
6. **Check the folder.** `sent` only once the named presets' files are gone. A preset the command did not name that disappeared too fails the command as DriverCrashed with `detail.lost`.

### On Linux

Studio on Linux paints its menu bar, so the helper (`linux/helper/menu_walk.py`) clicks the painted "File" it reads in the top 30 px of the main window, waits up to 3 s for each AT-SPI menu item, hovers a submenu's extents and clicks the last item's. It never calls an AT-SPI action on a menu item: on 2026-12-04 the click action on "Batch Preset Management" left Studio's main thread blocked for good. `/health` reports `presets: found` when both items show in one opening of the menu, which it then closes with Escape.

- **Import.** The bundle downloads to `~/.cache/spooled-studio-driver/presets/`, which the flatpak Studio reads. Import Configs opens GTK's chooser "Select profile to load:", which takes the bundle's absolute path: Ctrl+L, the path, and Open pressed over AT-SPI. Nothing is copied into a remembered folder. The dialogs and the folder check are the Mac's.
- **Delete.** The manager's row boxes are unnamed AT-SPI toggle buttons, each named by the label after it, with the state `checked` when ticked. The driver reads and toggles them with the box's own click action. It closes the manager with Escape and fails if it stays open 3 s.
- Preset files are never written by hand and Studio is never restarted for presets: Studio uploads a new user preset to Bambu Cloud and downloads a synced one again at its next start, so only its own import and delete keep the cloud in step.

On 2026-12-03, during the first real delete test, the manager opened with `GENESIS PLA+ 黒 @BBL X2D 0.4 nozzle` ticked, and that preset was lost from Studio. Re-importing fab's bundle restored it. The tests keep that case: a window that opens with another preset ticked deletes only the named one.

## slot-set

`{ kind: "slot-set", slot: "A1".."A4" | "Ext", preset }` sets an AMS slot's filament on the Device tab, the way the owner does by hand. The steps come from Studio's source (`AMSItem.cpp`, `AMSMaterialsSetting.cpp`, `FilamentSelectDialog.cpp`).

1. **Check the preset.** It must be a user preset Studio holds, or the command fails as BadRequest. Studio lists a user preset in the slot dialog only when it inherits nothing, names the X2D in `compatible_printers` and has a `filament_id`, which spooled's presets do.
2. **Find the slot.** The driver finds the slot's button in the accessibility tree the way load and unload do: `AXButton "A2 PETG"` for a filled slot, the second `AXButton "A1"` for an empty one. The first button with the slot's name re-reads the spool's RFID, so the driver never presses it. Vision does not read the name, which Studio draws inside a round icon.
3. **Open Materials Setting.** The driver presses the slot's button. On the real Device tab on 2026-12-04 that press alone opened Materials Setting. When no dialog opens, the driver clicks the pencil instead: it has no accessibility element, so the driver asks System Events for the button's frame and clicks 58 points below its top, centred, where the real Device tab draws the pencil under the material. That walk takes about 5 seconds. An empty slot draws no pencil and fails as ControlMissing.
4. **Choose the filament.** If Materials Setting does not already show the preset's alias (its name without `@BBL X2D 0.4 nozzle`), the driver clicks the field beside "Filament". Select Filament opens on Filament Manager, whose search covers spools only. So the driver opens System presets, clicks the preset's brand (`filament_vendor`, or Other), and clicks the row with the alias. Vision misreads Japanese, and two Elegoo PETG aliases differ only in Japanese. So every row with the alias's Latin words is a candidate, top first, and after each Confirm the driver reads the field's exact text from the accessibility tree. A wrong row is replaced by the next. Nothing reaches the printer until step 5.
5. **Confirm.** The driver presses Confirm, and Save Only if Studio asks "Add to Filament Library?". `sent` when Materials Setting closes. A tip that setting slots while printing is not supported fails as PrinterRefused. A dialog that stays open fails as DialogOpen with its text. On any failure the driver closes the dialogs it opened.

Only the printer's report proves the slot changed. spooled waits up to 20 seconds for the slot's report to show `tray_info_idx` equal to the preset's `filament_id`, and the material and temperature range spooled holds. [Slot write-back](../../docs/specs/spools/slot-write-back.md) lists how a write fails.

## slot-load and slot-unload

`{ kind: "slot-load" | "slot-unload", slot: "A1".."A4" | "Ext" }` loads a slot's filament into its nozzle, or unloads it, the way the owner does with the Device tab's Load and Unload buttons. Studio's AMS panel is a web view, so the slots and both buttons are buttons in the accessibility tree, seen read-only on 2026-12-04 and saved as `fixtures/device-idle.tree.md`.

1. **Start clean.** The command fails when Studio shows the Send print job dialog or any other dialog.
2. **Select the slot.** Each AMS slot shows twice in the tree: its name, such as `AXButton "A2"`, which re-reads the spool's RFID, and the slot itself below it, titled with its material, such as `AXButton "A2 PETG"`, or with the name alone when empty. The driver presses the later one. The external holder is `AXButton "Ext PLA"`, after a static text "Ext". A missing slot fails as ControlMissing. On the real Device tab that press also opened Materials Setting for a filled slot. The driver closes it with Escape, which sends nothing, and the slot stays selected with Load enabled, as seen on 2026-12-04.
3. **Press Load or Unload.** The buttons are `AXButton "Load"` and `AXButton "Unload"`. Studio greys them out with a reason as their help text, which the driver passes on as PrinterRefused: "Choose an AMS slot then press "Load" or "Unload" button to automatically load or unload filament." with no slot selected, "The printer is busy with another print job." during a print. Studio's source (`AmsControlWeb/ViewModel.cpp`, `get_switch_info`) adds an empty slot, a slot already loaded, a slot not loaded for Unload, and an extruder already changing filament.
4. **Answer the confirmation.** Load and Unload normally open no dialog. A filament of unknown type gets an OK-only warning, which fails the command with its text. Any dialog is answered as in "How the driver finds things".

Studio chooses the nozzle. The X2D's AMS is connected to one extruder, bits 8 to 11 of the AMS `info` field, and Studio offers a nozzle choice only with a Filament Track Switch fitted. The external holders are AMS 254 for the left nozzle and AMS 255 for the right; the Device tab shows one Ext at a time under tabs "AMS 254" and "AMS 255", and the driver presses whichever Ext shows. `sent` means the press went through. spooled waits for the printer's report of which slot each nozzle holds.

## Device tab settings

Studio 02.09 draws its Device tab's controls as a web page. WebKit lists that page in the accessibility tree only in part: on 2026-12-04, during a print, the tree held the two nozzle fields and nothing below them (`fixtures/device-printing-partial.tree.md`). The driver uses the tree when it lists a control. Otherwise it reads the Control panel from a screenshot: the heater rows run from the Control title down to Fan, left nozzle, right nozzle, bed and chamber, and the speed button is the percent on the Lamp button's row. The windows the controls open are drawn, and the driver reads those from a screenshot too. Only the printer's report proves a setting changed, and spooled waits for it. The steps come from Studio's source (`ControlPanelPage.tsx`, `ViewModelActions.cpp`, `StepCtrl.cpp`). None has been tried on the real Studio.

- **speed.** The speed button is labelled with the speed in percent: 50 Silent, 100 Standard, 124 Sport, 166 Ludicrous. Any other percent fails as BadRequest. The driver presses the button, reads the four level names from the popup and clicks the bar halfway between the current level and the next, once per level. Studio sends each level as it is reached. Escape closes the popup.
- **temperature.** The nozzle fields follow a static "L" or "R"; the bed and chamber fields follow them, bed first. The driver focuses the field, by pressing it or by clicking its target number in the screenshot, presses Cmd-A and Delete, types the target and reads the field back the same way. It presses Enter only when the field shows exactly the target, and otherwise types the earlier value back and presses Enter, because the field also commits when it loses the focus. Studio's limit warning under the field, or any dialog after Enter, fails as PrinterRefused with Studio's words, and the driver closes the dialog with Cancel.

## Self-check

`pnpm self-check` runs the same check as `GET /health`, prints the result, and exits 1 when the check fails, Studio or any control is missing, or the Camera panel keeps playing. A scheduler can alert on the exit code after each Studio update and once a day. The self-check only finds controls. It never presses Pause, Resume, Stop, Load, Unload or the speed button, never types into a field, and never opens a file.

`load` and `unload` are `found` when the Device page lists the Load and Unload buttons, greyed out or not. `speed` is `found` when the Device page lists a button labelled with a percent, or its screenshot shows a percent beside Lamp. `temperatures` is `found` when it lists all four temperature fields, or its screenshot shows all four heater rows. The self-check presses none of them.

`presets` is `found` when System Events finds File > Import > Import Configs... and File > Batch Preset Management without opening the menus. `slots` is `found` when the Device page's tree lists the button of slot A1 or Ext. A Studio with no printer connected shows no slots.

`print` is `found` when Studio's program is at `STUDIO_APP_PATH`, because the driver hands files to Studio through it. The print button and the Send print job dialog live on Studio's Prepare and Preview tabs, and the self-check stays on the Device tab, so a renamed print button or dialog shows up only as a failed print-prepare with its reason.

## How the driver finds things

Every control is found by its label, never by position, so a moved button keeps working.

- **Pause, Resume and Stop** are labelled buttons in Studio's accessibility tree. Pause and Resume are one Studio button whose label follows the print, so `/health` reports both as found when that button shows either label. Pause fails when the button shows Resume, and Resume fails when it shows Pause.
- **The Device tab and the printer's name** are drawn by Studio on macOS and absent from the accessibility tree. The driver reads them from a screenshot of Studio's window. On Linux the Device tab is an AT-SPI panel described "Device", which the driver presses; the printer's name is read from the screenshot on both. "No printer" there counts as no printer. The Device tab is the word "Device" along the top. The printer's name sits above "Status" in the Device page's side list.
- **Confirmation dialogs** open as a separate "Bambu Studio info" window whose buttons are custom-drawn. After every press the driver waits up to 3 seconds for that window, reads its screenshot, and clicks the button that carries out the command. Labels match with spaces and case ignored, because RapidOCR on Linux drops or adds spaces ("Printplate", "Prin ting Progress"). A command word, such as "Stop", always matches. OK, Yes and Confirm match only when the dialog also offers Cancel, No or Keep it On, because a dialog with OK alone is a message, such as an error. When no button matches, the driver clicks OK, Cancel, Close, No or Keep it On if the dialog has one, and reports `failed` with the dialog's text. A dialog already open before a command makes the command fail with its text.

## Starting a print

1. **Start clean.** print-prepare fails when Studio already shows the Send print job dialog or any other dialog, and reads that dialog's text into the reason.
2. **Check the plate.** The driver downloads the file with no key and lists the plates that carry G-code (`Metadata/plate_<n>.gcode`). Studio selects the first sliced plate when it loads a file, and its plate picker is drawn on the 3D canvas, out of reach. So `plate` must be the file's first sliced plate. Any other plate fails with a reason before Studio is touched. A file exported with "Export plate sliced file" holds one sliced plate.
3. **Leave the Prepare tab.** The print button is in the accessibility tree only on the Prepare and Preview tabs. When it shows, the driver clicks the Device tab first, so the button appearing later means Studio loaded the new file.
4. **Open the file.** On macOS the driver runs `BambuStudio --single-instance <file>`. Studio's "Keep only one Bambu Studio instance" setting is off by default, and with it off, a file opened through Finder or cua-driver's `launch_app` starts a second Studio. With `--single-instance`, the new process hands the file to the running Studio and exits. Studio replaces the open project with the file. On Linux, Studio 2.9.2 has no `--single-instance` and a second Studio crashes, so the driver presses the Home tab (AT-SPI, description "Home"), clicks the drawn "Open Project" it reads from a screenshot, and in the GTK chooser "Choose one file (3mf):" presses Ctrl+L, types the path and presses Open over AT-SPI. Studio took the file once the chooser is gone and the main window's title shows the project (the file name without `.gcode.3mf`), or once Studio asks something, which step 5 answers. While it waits for the chooser the driver also looks for any other titled window every poll and answers it by step 5, then waits for the chooser again for a fresh 10 seconds, because Studio asks about unsaved changes as soon as Open Project is clicked, before the chooser opens. If the chooser does not open within 10 seconds with no dialog on screen, print-prepare fails as NotConfirmed with `detail.windows` listing every window as `title#id on|off`. If Studio does not take the file within 30 seconds, it fails with the reason and presses the chooser's Cancel. Before it hands the file over, on both systems, the driver records the project in `opened-project.json` in its state folder (`~/.local/state/spooled-studio-driver` on Linux). It keeps the project it replaces as a second record, because the prompt is about that one. A command that reads the main window's title deletes every record whose project the title does not show.
5. **Answer load dialogs.** Studio's "Loading..." progress window is not a question: its Cancel aborts the load, so the driver presses nothing in it and keeps waiting, and answers any dialog beside it. "Bambu Studio - Save" asks about the open project's unsaved changes. When the main window's title, without its `*`, is exactly a recorded project and that file is under the driver's prints folder, the driver opened that project itself, so it presses No and carries on. It never ticks "Remember my choice." and never presses Yes. For any other project it presses Cancel and fails as DialogOpen with the prompt's text and `detail.mainTitle`, so the owner's work is never thrown away. The same rule holds on the Mac after `--single-instance`. The driver never edits `BambuStudio.conf`. `GET /health` and `pnpm self-check` read its `save_project_choise` and report `unsavedPrompt`: `remembered` when the value is not empty, which fails the self-check, because Studio then discards unsaved changes in any project without asking. Stop the Studio session, set the key to `""`, and start it again to clear it. "Customized Preset" and "Modified G-codes" are notes, and the driver presses their OK, never "Don't show again". Any other dialog fails the command with its text, after the driver closes it with OK, Cancel, Close or No. After the load Studio may show an untitled toast, "Successfully synchronized Printer information", which closes by itself; the driver presses nothing in it, never "Continue to sync filaments", and goes on once no untitled window has shown for 1.5 seconds, or after 9 seconds.
6. **Press Print plate.** Studio switches to Preview after loading a file that holds only G-code, with its print button labelled "Print plate". The button's drop-down can relabel it ("Send" saves to the printer's storage instead), so any other label fails with a reason. On the Mac a greyed-out Print plate fails as PrinterRefused. On Linux the button is not in AT-SPI, so the driver reads it from a screenshot of the main window, and a green fill means sliced. A file that also holds its meshes opens on Prepare, unsliced, with Print plate grey. Then the driver slices it with the project's own settings:
   - It reads the plate once. Print plate green: it presses Print plate. Neither button read: ControlMissing. Slice plate not green, or a progress line (`slicing` or `n%`): NotConfirmed, retry `safe`. It presses nothing in either failure.
   - Slice plate green and Print plate grey: the slice button must read "Slice plate", not "Slice all", and the plate must be 1, which Studio selects when it opens a project with models. Otherwise it fails as BadRequest before any click.
   - It clicks Slice plate once. On a two-nozzle printer Studio then opens "Filament grouping" with the project's grouping; the driver clicks its OK and nothing else. With no OK it presses Cancel, which slices nothing, and fails as ControlMissing.
   - The plate counts as sliced when Print plate is green on two reads in a row; then the driver presses Print plate. A plate that shows ready to slice with no progress for 5 seconds fails as PrinterRefused, "Studio could not slice plate 1", with the canvas text in `detail.canvas`. Any other titled dialog closes with Cancel, Close or No, or OK when it is the only button, and fails as DialogOpen. No Print plate within 4 minutes is NotConfirmed, retry `safe`.
   - The driver sends no key to the main window: no Ctrl+R, no Ctrl+Shift+G. A whole print-prepare that slices fits in the driver's 8 minute print limit, and spooled waits 9.
7. **Read the dialog.** The Send print job window opens on screen. Its controls are painted by Studio, so the driver reads its screenshot. It waits until "Synchronizing device information" and "Connecting to server" are gone, the printer box shows talos, and the filament boxes show. Each box has the filament's type on its colour and the slot under it. The colour is the box's most common pixel colour. When the dialog never gets there, the driver sends Escape to that dialog's window and fails with what it shows. On Linux the driver finds the dialog by its title (`xdotool search --name`), not through the window list, which left it out on 2026-12-05. A capture of it that is all one colour (black, as Xvfb showed it for over 2 minutes) is not read: the driver raises the window and rests the pointer in it, at once and then at most every 1.5 s, and fails as NotConfirmed if it stays blank 20 s. There it closes the dialog with the window manager's close box, because the dialog ignores Escape, and sends it no key. A slot label read with its dropdown arrow, such as `A2~`, reads as `A2`.

   Studio may show a calibration notice in the dialog, "If the filament/nozzle of the main extruder hasn't changed, the last calibration value will be reused". It blocks nothing. The driver never takes a line that says "calibrat" for a filament, and near such a line it skips lines longer than 40 characters, the notice's wrapped rest.
8. **Send.** print-send reads the dialog again. It fails without pressing when the dialog no longer shows talos, when a blocking status shows (such as "The printer is busy on other print job" or "Not all filaments used in slicing are mapped"), or when Send is grey instead of Studio's green. Otherwise it clicks Send. A "Pre-print check" window means Studio has a warning the owner has not seen, so the driver presses its Cancel and fails with the warning, and the dialog stays open for print-cancel. "Failed to send the print job" fails the command. A closed dialog is `sent`. Studio then jumps to the Device tab, and the driver stops the Camera panel there.
9. **Cancel.** print-cancel sends Escape to the Send print job dialog's window, which closes it through the same handler as its close box. On Linux it clicks the close box instead.

## The Camera panel

Studio's Device tab has a Camera panel that plays the printer's camera. While it plays, the printer answers spooled's own camera busy. The driver keeps Studio on the Device tab, so it keeps the panel stopped: the self-check and every command look at the panel and stop it when it plays.

- **Playing** shows a "Live" badge on the video. **Stopped** shows "Video Stopped." in the bar under the video. On Linux the panel shows a still with a play button, "Non-live image.", which also counts as stopped. Anything else reads as `unknown`, as does a window that is minimised or hidden, because a screenshot needs it on screen.
- The play and stop button is an unlabelled round icon at the left end of that bar, absent from the accessibility tree. The driver finds it in the screenshot between the "Camera" title and the "Printing Progress" title below: the leftmost roughly square shape about one line of text tall that stands out from the bar, in the light theme or the dark one.

Text is read with macOS Vision through the small Swift helper in `ocr/`. Vision ships with macOS, so the Mac needs nothing from Homebrew, and Vision reads Studio's small anti-aliased interface text reliably and returns a box for every line, which the click needs. Tesseract would add a dependency and misreads small interface text more often.

cua-driver 0.1.5 takes a click in the full-resolution pixels of the window's screenshot and turns them into screen points by the display's backing scale, so the driver clicks Vision's boxes as they are. Earlier cua-driver versions scaled clicks to `max_image_dimension`; with that, a click on Studio's main window, wider than 1568 pixels, landed at half the distance, and the Device tab ignored it on 2026-12-03.

## Tests

`pnpm test` runs against saved accessibility trees and screenshots from Studio on 2026-12-03, in `fixtures/`, with a fake cua-driver. The Linux tests convert the AT-SPI dumps in `fixtures/linux/` with `linux/helper/ax_tree.py` (needs `python3`), open a file through a fake helper's chooser, and read the Mac and Linux screenshots with RapidOCR through the real helper, which runs only where `linux/helper/.venv` and `python3-gi` exist (ceres), like the Vision test only on macOS. The print tests use screenshots of the Send print job dialog built in `src/test-support/print-dialogs.ts` from Studio's source (`SelectMachine.cpp`, `AmsMappingPopup.cpp`, `PrePrintChecker.cpp`), because Studio keeps that window hidden between prints, where it has no accessibility tree and screenshots blank. `fixtures/light-dialog.png` is the light warning Studio showed during a print, the only "Bambu Studio info" dialog seen so far; the tests use it for the generic dialog handling. `fixtures/camera-playing.png` and `camera-stopped.png` are the Device page in the dark theme, with the video blanked out apart from its Live badge. The Vision test runs only on macOS after `pnpm build:ocr`.

## Not yet verified on the real printer

- **slot-set ran once on the real Studio.** On 2026-12-04 it set A2 to "ELEGOO 高速 PETG ブラック @BBL X2D 0.4 nozzle", which A2 already held: pressing A2's button opened Materials Setting, the field already showed the alias, and Confirm closed it. Still UNVERIFIED: the pencil click, which that run never needed; choosing a different preset in Select Filament; and an empty slot.
- **slot-load and slot-unload are UNVERIFIED.** Only the idle Device page with no slot selected has been seen, on 2026-12-04. Whether pressing a slot's accessibility button selects it and enables Load, whether a press of Load or Unload goes through as an accessibility press, and which Ext the page shows are untested. The first real test unloads and loads one AMS slot with the owner at the printer.
- presets-import and presets-delete ran end to end on the real Studio on 2026-12-03: a throwaway preset was imported and deleted, and the seven real presets were untouched.

- Pause, Resume and Stop have never been pressed on the real Studio, so their confirmations, if any, are unknown. The first real test is a small test print the owner starts.
- The driver's own camera stop: the stop button was clicked at the point the driver computes on 2026-12-03 and the panel stopped, but the driver's code has only found that point in saved screenshots, because the panel was already stopped afterwards.
- How soon Studio restarts the Camera panel by itself. It stayed stopped on the Device tab for the 5 minutes watched.
- Pause and Stop stay in the accessibility tree while the printer is idle, greyed out: seen on 2026-12-04.
- **Every step of starting a print is UNVERIFIED.** Nothing has opened a file, pressed Print plate, or pressed Send in the real Studio. The steps come from Studio's source and from read-only snapshots. The first real send runs with the owner watching. These are the parts most likely to need a fix:
  - Whether `BambuStudio --single-instance <file>` hands the file to the running Studio and exits, and whether Studio raises its window when it does.
  - Whether the Send print job dialog's painted text and the filament boxes read cleanly through Vision, and how an X2D's two nozzles lay out the boxes.
  - Whether Escape, posted to Studio while it is in the background, reaches the dialog.
  - Whether Studio closes the dialog after a failed send as well as after a good one.

## The Linux backend

The production driver runs on ceres, under the virtual display `:77`, beside its own signed-in flatpak Studio. `linux/README.md` has the session, the install and the sign-in. The domain, the use cases, the HTTP contract and the dialog rules are shared; `src/studio-live.ts` picks the backend by platform.

- **One helper process.** `linux/helper/studio_desktop.py` implements cua-driver's part and Vision's part: it lists the display's windows (`xprop`, `xwininfo`), writes a window's AT-SPI tree in cua-driver's tree format (`linux/helper/ax_tree.py`), presses an element with its AT-SPI action or else clicks the centre of its extents, clicks and types with xdotool, screenshots one window with `xwd -id`, and reads text with RapidOCR. The driver speaks to it over JSON lines (`src/infrastructure/desktop-helper.ts`) and starts it again when it dies, does not answer within 60 seconds, or finds no Studio: a helper started before the session unit restarted keeps the old bus and would never find the new Studio. It runs with the uv venv beside it (`uv sync` in `linux/helper`), which sees the system's `python3-gi`.
- **The tree.** Only nodes AT-SPI marks "showing" are written, because Studio keeps its hidden pages in the tree. A node's AT-SPI name becomes its title, its description its help, a label's text its value, and a button that is not enabled and sensitive is `DISABLED`. The text of a password field, and of any field in the Login window, is never read.
- **Screenshots.** One window at a time, never the whole screen, which shows Studio's dialogs black. Xvfb keeps no pixels of a covered window, so the helper activates the window first; openbox then focuses a modal dialog over it, as macOS keeps Studio's modal dialog the key window.
- **Pause and Resume.** Signed in with talos idle (2026-12-04, `fixtures/linux/device-idle.*`), Pause and Stop are push buttons with descriptions "Pause" and "Stop" and a click action, both disabled, so `/health` reports `pause`, `resume` and `stop` as found. With no printer the greyed-out Pause was an unlabelled button. Whether Pause keeps its description while a print runs, and turns to "Resume" when paused, is UNVERIFIED.
- **Window size.** At the session's default 1198x773 the AMS panel cuts off Ext, Unload and Load, so opening the Device page sets a main window narrower than 1900 px to 1918x1050 at (0, 0) (helper op `fit`, `STUDIO_FIT_WIDTH` and `STUDIO_FIT_HEIGHT`).
- **Reading the Device page.** RapidOCR misses small text at scale 1: slot names, and a heater row's target box read as a second slash (`25  / /0`). So the page is read whole at scale 1, then the Control panel (from "Control" to "Lamp") and the AMS panel below it (down to the Auto-refill, Unload and Load row) are read again cropped and enlarged 2x, both to the window's right edge. A crop's line replaces a whole-window line it covers by half or more. Heater rows take one or more separators.
- **AMS slots, Load and Unload** are painted, not in AT-SPI. A slot is a line reading exactly A1 to A4 or Ext, and its box is the line 40 to 110 px below it within 30 px of its centre, which reads the material ("Empty" when empty). The driver clicks the box's centre, never the name, and a slot whose name or box is not read is ControlMissing. Load and Unload are their exact words; one whose fill around its words is at least 60% rgb(206, 206, 206) is greyed and fails as PrinterRefused, "Studio shows Load greyed out for A2", without a press. slot-set has no pencil fallback on Linux, and its Materials Setting and Select Filament steps are UNVERIFIED there.
- **Presets.** See "Filament presets", On Linux.
- **StudioMissing** tells the owner to restart the session unit on ceres, not to start Studio on the Mac. The first check after a session restart asks a new helper before it reports Studio missing.
- **Slicing.** print-prepare slices a plate Studio opened unsliced (step 6 of "Starting a print"). From Studio's source and fixtures only: the slice time of Holder v2 on ceres, what a failed slice shows, and the Send dialog's calibration notice are UNVERIFIED until the live steps in `docs/print-prepare-slice.md` run.
- **UNVERIFIED** on Linux: speed and skip-objects, which read Studio's web panels.
- **The screen lock** does not exist on Xvfb, so that check always passes.

## A Linux version

The Linux backend above must match the macOS one in five things:

1. **The contract.** The three endpoints above with the same bodies, status codes and bearer token, so spooled cannot tell the two apart.
2. **Controls by label.** Pause, Resume and Stop are found by their labels in the accessibility tree (AT-SPI on Linux), never by position. Pause and Resume are one button whose label follows the print, and both report found when it shows either label.
3. **The dialog handling.** After a press, a "Bambu Studio info" window is read from its screenshot and answered by the rules in "How the driver finds things": the command's own word always, OK, Yes or Confirm only beside a way out, otherwise close it with its way out and fail with its text. An already open dialog fails the command.
4. **The Camera panel kept stopped.** Read its state from "Live" and "Video Stopped.", stop it when it plays, and report `camera` in `GET /health`.
5. **Starting a print.** print-prepare, print-send and print-cancel with the same bodies, results and failure reasons. The Linux version must hand the file to the running Studio and never start a second one. Studio 2.9.2 on Linux has no `--single-instance`, so it opens the file through the Open Project chooser (step 4 of "Starting a print"). It must take only the file's first sliced plate, start from the Device tab, cancel the unsaved project prompt and fail, press only a print button labelled "Print plate", wait for the dialog to show talos and the filament boxes, and give each filament its slot as the dialog writes it with its colour as `#rrggbb`. It must never confirm a "Pre-print check", and it must count a send as `sent` only when the dialog closes. Studio draws the dialog itself, so the Linux version reads it from screenshots too.
