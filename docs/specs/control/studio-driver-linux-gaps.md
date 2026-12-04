# Studio driver on Linux: presets, slots, load, unload and temperatures

**Status.** proposal, written 2026-12-04 for the design-then-implement handoff, after handoff 2 of [studio-driver-linux.md](studio-driver-linux.md) · **Owns.** the five controls `/health` reports `missing` on ceres, and two fixes to the Linux contract · **Needs.** onesc for the live preset test (it writes one throwaway preset to his Bambu Cloud and deletes it) · **Size.** medium, in three ordered handoffs.

## Goal

onesc moves the driver from the Mac to ceres only when the Linux driver does everything the Mac driver does. On 2026-12-04 `/health` on ceres reads `presets`, `slots`, `temperatures`, `load` and `unload` as `missing`. This spec gives the Linux backend each of them with the same commands, bodies and failures as the Mac, so spooled cannot tell the two apart. It also settles two contract questions: what `/health` answers without Studio, and the StudioMissing text on Linux.

## What was measured, and what is inferred

Measured on ceres, 2026-12-04, Studio 2.9.2 flatpak on `:77`, talos idle. **M** = measured, **I** = inferred. Studio's source is GitHub master at 0fb12db (02.09.02.62).

**Presets**

1. **M** The painted "File" at window point (38, 14) opens Studio's File menu as a GtkMenu. While it is open, AT-SPI lists it under the app as `window > menu > menu item`, with "Import > Import Configs..." and "Batch Preset Management" (each with a `click` action) and screen extents. When the menu is closed, AT-SPI lists no menu at all. The popup is an override-redirect window, so `_NET_CLIENT_LIST` does not show it.
2. **M** Calling the AT-SPI `click` action on "Batch Preset Management" opened the manager, and then Studio's main thread stopped for good: it waited on a futex, every AT-SPI call timed out after about 16 s, and Escape and Alt+F4 did nothing. Only a session restart cleared it. A pointer click at the centre of the same menu item's extents opened the manager and Studio stayed responsive. **I** The action call blocks while the menu handler runs the manager's modal loop. Rule: never use an AT-SPI action on anything that opens a modal window; click its extents.
3. **M** The same pointer route opens Import Configs: hover "Import", then click "Import Configs...". Studio opens a GTK file chooser titled "Select profile to load:", with a filter that takes `.bbsflmt`, and Cancel and Open as AT-SPI push buttons. Cancel over AT-SPI closed it.
4. **M** In "Management user presets", the Filament presets tab is painted (OCR reads "Filament presets (8)"). Each row is an unnamed `toggle button` (18x18, `click` action) followed by a `label` whose name is the preset's full name. A ticked box has the state `checked`. The AT-SPI `click` action ticks and unticks a box, and the group row follows by itself. Delete is a `panel` whose description is its disabled tooltip. OCR reads "Delete". Escape closes the manager. Saved as `fixtures/linux/presets-manager-filament.*`.
5. **M** A throwaway preset written as files (`<name>.json` copied from a user preset, renamed, plus `<name>.info` with `sync_info = hold`) showed up in the manager after a session restart. It was never uploaded: its `.info` kept an empty `setting_id` through two restarts. After removing both files and restarting, the folder held the 14 files it started with. All 7 JSON files are byte-identical to before.
6. **M** Every Studio start rewrites the `.info` files from the cloud's list. During this test, the cloud's newer `updated_time` for "ELEGOO TPU 95A 半透明" replaced the local one (1796225859 → 1796395508). No setting changed. The `updated_time` Studio writes is 8 hours ahead of ceres' clock (1796395508 = 23:45:08 JST, written at 15:45:08 JST).
7. **I** (from source; not measured, because it writes to onesc's cloud) A file-written preset with an empty `sync_info` and `setting_id` is uploaded as a new cloud preset by Studio's sync thread within seconds (`GUI_App::sync_preset`, `request_setting_id`). A synced preset whose files are removed comes back at the next start: `need_sync` is true for a preset that is not on disk, so Studio downloads it again. Studio deletes a preset from the cloud only through its own delete UI, which queues the `setting_id` in memory (`delete_preset_from_cloud`). A file edit to a synced preset wins only when its `updated_time` is newer than the cloud's (see 6), or else the cloud's copy replaces it.

**Conclusion.** Files alone cannot delete a synced preset, and file edits race the cloud's clock. The Linux backend drives the same UI as the Mac, so Studio syncs as it does on the Mac. Studio does not need a restart.

**Slots, Load and Unload**

8. **M** No AT-SPI node is named A1 to A4, Ext, Load, Unload or a material. A live dump of the Device page has "Auto-refill" and 6 "Empty" labels, and those belong to the hotend rack.
9. **M** The session's main window is 1198x773. At that width the AMS panel shows A1 to A4 but cuts off Ext, Unload and Load. Set to 1918x1050 at (0, 0) with `xdotool windowsize/windowmove`, it shows all of them (`fixtures/linux/device-idle-wide.png`). The window was set back afterwards.
10. **M** RapidOCR on the whole window at scale 1 reads the materials ("PETG", "Empty", "PLA"), "Ext", "Unload" and "Load", but only "A2" of the four slot names. The same region cropped and enlarged 2x reads "A1", "A2", "A3" and "A4" in all 5 crops tried (2x and 3x, at both window widths). One 2x crop of the whole right panel read "Load" as "pa", while scale 1 read it right. So one read is not enough, and the driver unions the reads.
11. **M** Greyed Load and Unload are filled rgb(206, 206, 206) with text rgb(144, 144, 144). A slot's box is filled with its filament's colour (A2 holds black PETG and is black). The enabled colours of Load and Unload were not seen, because selecting a slot was not tried.

**Temperatures**

12. **M** `/health` called twice in a row answered `temperatures: missing`, then `found`. Cause: at scale 1, RapidOCR read the left nozzle row as `25  / /0` (`fixtures/linux/device-idle-slash.png`). The edge of the target box reads as a second slash, `heaterNumbers` does not match, three rows are found instead of four, and `findHeaterRows` gives up. The Control panel cropped at 2x read `25/0`, `26/0`, `23  /0`, `21  /0`.
13. **M** AT-SPI has four unnamed `text` nodes in the Control panel with no extents. The Mac finds the fields by the title "Set Temperature", so `findTemperatureFields` finds none on Linux.

**Contract**

14. **M** Right after a session restart, the first `/health` answered 200 with `studio: "missing"` while Studio was up, and the next call answered `running`. The helper is replaced when it finds no Studio, but that call still answers `missing`.
15. **M** `/health` answers 200 with `studio: "missing"` (14). `POST /commands` answers 503, and so do the `/presets/*` endpoints when Studio's folders cannot be read (`api.ts`). The README is right, and criterion 2 of `studio-driver-linux.md` is corrected in this branch.

## Decisions

1. **Menus.** The Linux `AppControls.pressMenuItem(pid, path)` clicks the painted "File" (found by OCR in the top 30 px of the main window, text ending in "file", spaces and case ignored). It waits up to 3 s for the AT-SPI `menu` with the next name, moves the pointer to the centre of that node's extents to open each submenu, and clicks the last item. It never calls an AT-SPI action on a menu item (finding 2). `hasMenuItem` opens the menu the same way, reads it, and closes it with Escape. `/health` reports `presets: found` when both preset items are found in one opening.
2. **Import.** The download goes to `~/.cache/spooled-studio-driver/presets/` on Linux (the default of `STUDIO_DRIVER_DOWNLOAD_PATH`), which the flatpak Studio can read, as it reads the print folder. The chooser "Select profile to load:" takes the absolute path, as print-prepare does: Ctrl+L, type the path, press Open over AT-SPI. There is no copy into a remembered folder, so `placeForPanel` and its BadRequest are macOS only. The use case chooses through a new `StudioBackend.fileChooser: "folder-panel" | "path"`. "Overwrite config" and "Import result" are answered from OCR as on the Mac. The folder check after the import does not change.
3. **Delete.** The manager is opened through decision 1. Its tab is clicked by OCR, as on the Mac. The Linux `checkboxes` op returns each `toggle button` that is followed by a `label`, as `{ label: <that label's name>, ticked: checked }`. `toggle` uses the box's AT-SPI `click` action (finding 4). The Linux `closeWindow` raises the window, presses Escape and waits up to 3 s for it to go, and fails with a DriverError if it stays. Everything else, including SelectionMismatch, is the shared use case.
4. **Main window size.** On Linux, `openDevicePage` sets Studio's main window to the display size minus the frame (1918x1050 at 0, 0 on 1920x1080) when it is narrower than 1900 px, before it reads the page. The new helper op is `fit`. On the Mac this is a no-op.
5. **Reading the Device page.** On Linux, `readDevicePage` reads the main window at scale 1. Then it reads two crops at 2x: the Control panel, from "Control" down to "Lamp", and the AMS panel, from the slot-name row down to "Load"/"Unload", with the panel's right edge as the window's right edge. The helper's `ocr` op gets an optional `crop: { x, y, width, height }` and `scale`, and returns boxes in window pixels. The lines are the union of all three reads. A line from a crop replaces a line from scale 1 whose box overlaps it by half or more. `/health`, temperature, slot-set, slot-load and slot-unload all read through it. On the Mac it is the single read it is today.
6. **Temperatures.** `heaterNumbers` takes one or more separators: `(\d{1,3})\s*(?:(?:[/|Il]\s*)+|\s1(?=\d{3}\b))(\d{1,3})`. With decision 5, the rows come from the 2x crop.
7. **Slots.** The new pure function `findSlotsOnScreen(lines)` answers `Map<SlotName, { at: Point, material: string }>`. A slot is a line that reads exactly `A1`..`A4` or `Ext`. Its box is the nearest line below it, 40 to 110 px lower at scale 1, whose centre is within 30 px of the label's centre. `material` is that line's text ("Empty" for an empty slot). The click point is the centre of the box, never the slot name: on the Mac the name button re-reads the spool's RFID, which acts on the printer. A slot whose name or box is not read is missing, and the driver never guesses a slot from its order. `/health` reports `slots: found` when A1 or Ext is found. RapidOCR can read two neighbouring boxes as one line ("Empty Empty" across A2 and A3, measured 2026-12-04). Such a line is split into words, each given its share of the line's width by its characters, and a slot takes the words whose centres lie in its column. slot-set on a slot whose box reads "Empty" fails as PrinterRefused, "Put a spool in A2 first", before it clicks anything.
8. **Load and Unload.** Found as lines reading exactly "Load" and "Unload". A button counts as greyed when at least 60% of the pixels inside its text box, padded by 8 px, are within 8 of rgb(206, 206, 206). A greyed button fails as PrinterRefused, "Studio shows Load greyed out for A2", because the Linux backend has no tooltip text. After pressing the slot, the driver closes Materials Setting with Escape if it opened, as on the Mac.
9. **StudioMissing text.** `StudioBackend` gets `startStudioFix`. On the Mac it stays "Start Bambu Studio on the Mac, sign in, and leave its main window open". On Linux it is "Restart Studio on ceres with `systemctl --user restart spooled-studio-session`, then check `/health` shows signedIn true". `studioMissing` takes the fix from the backend wherever its caller has none. `fileUnavailable` says "the machine that runs the driver" in place of "the Mac".
10. **Health after a restart.** When the helper is replaced because it found no Studio, the driver asks the new helper once before it answers `studio: "missing"` (finding 14).

## Acceptance criteria

1. When `/health` runs on Linux with Studio signed in and talos idle, it shall report `presets`, `slots`, `temperatures`, `load` and `unload` as `found`, and it shall do so 10 times in a row.
2. When the driver opens a File menu item on Linux, it shall click the item's AT-SPI extents with the pointer and shall never call an AT-SPI action on a menu item.
3. When presets-import runs on Linux, the driver shall open Import Configs through the File menu, type the bundle's absolute path into "Select profile to load:", answer "Overwrite config" with Yes to All and "Import result" with OK, and answer `sent` only when Studio's user folder holds every preset of the bundle, as on the Mac.
4. When presets-delete runs on Linux, the driver shall tick exactly the named rows through AT-SPI toggle buttons, read the ticks back from their `checked` state, and refuse any other set with SelectionMismatch before it presses Delete.
5. When the driver leaves Batch Preset Management on Linux, it shall close the manager with Escape and check that it is gone.
6. If the main window is narrower than 1900 px when the Device page is read on Linux, then the driver shall set it to the display size first.
7. When the Device page is read on Linux, the lines shall be the union of the scale 1 read and the 2x reads of the Control and AMS panels.
8. When a heater row reads `25  / /0`, the driver shall read current 25 and target 0.
9. When a slot command runs on Linux, the driver shall click the slot's material box and never its name. If the name or the box is not read, then the command shall fail as ControlMissing.
10. If Load or Unload is greyed out, then slot-load or slot-unload shall fail as PrinterRefused without pressing it.
11. If Studio is missing on Linux, then the StudioMissing `fix` shall name the session unit on ceres and shall not say "the Mac".
12. When `/health` runs without Studio, it shall answer 200 with `studio: "missing"`. `POST /commands` shall answer 503.
13. When the helper is replaced because it found no Studio, `/health` shall ask the new helper before it reports `missing`.

## Handoffs, in order

1. **Contract, temperatures, window size** (criteria 6, 7, 8, 11, 12, 13). Small. Done when the offline tests pass and `/health` on ceres shows `temperatures: found` 10 times in a row.
2. **Slots, Load and Unload** (criteria 1 for slots, load and unload, 9, 10). Done offline on the fixtures. Then live, printer idle and onesc told first: slot-load on an empty slot must fail as PrinterRefused, Load greyed, and nothing moves. A real load or unload waits for onesc.
3. **Presets** (criteria 1 for presets, 2, 3, 4, 5). Done offline with a fake helper. Then live, with onesc's yes: import a one-preset bundle named "spooled probe delete me @BBL X2D 0.4 nozzle", check that its `.info` gets a `setting_id` (cloud upload), delete it with presets-delete, and check that it does not come back after a session restart. Before and after, compare `sha256sum` of every `.json` in the user folder: the seven real presets must not change.

## Files likely to change

- `linux/helper/studio_desktop.py`: ops `menu` (open the File menu, list showing menu nodes with extents), `fit`, `ocr` with `crop` and `scale`. `checkboxes`/`toggle` read toggle buttons followed by labels.
- `src/infrastructure/linux-desktop.ts`: `pressMenuItem`, `hasMenuItem`, `closeWindow`, `openPanel`/`chooseFile`/`cancelOpenPanel` for "Select profile to load:", `fitWindow`.
- `src/domain/services/app-controls.ts` (`fitWindow`), `src/domain/services/studio-backend.ts` (`fileChooser`, `startStudioFix`, `zoomReads`), `src/domain/services/cua-driver.ts` (`TextReader.readRegion`).
- `src/application/use-case/presets.ts` (path chooser branch), `open-device-page.ts` (fit, `readDevicePage`), `check-studio.ts`, `slot-button.ts`, `slot-feed.ts`, `slot-set.ts` (screen slots on Linux), `device-settings.ts`.
- `src/domain/services/screen-text.ts` (`heaterNumbers`, `findSlotsOnScreen`, greyed test), `src/domain/models/failure.ts`, `src/infrastructure/config.ts` (Linux download path), `src/infrastructure/desktop-helper.ts` (criterion 13), `src/studio-live.ts`.
- `apps/studio-driver/README.md`: "The Linux backend" and "Filament presets" for Linux. Do not touch other files without flagging it.

## Non-goals and constraints

- No preset writes through files, and no restart of Studio for presets (findings 5 to 7).
- No call to Bambu Cloud from the driver, and nothing read from Studio's login files.
- No change to the HTTP contract, the Mac backend's behaviour, or spooled.
- slot-set's Materials Setting and Select Filament on Linux are not designed here. They were not opened (opening them selects a slot). Handoff 2 records what they show in AT-SPI and OCR and stops if the Mac steps do not fit.
- No AT-SPI action on menu items or on anything that opens a modal window.
- The camera's "Non-live image" state (`camera: unknown`) is not in scope. See Open.

## Test plan

Run `mise run check` in the worktree, and `pnpm test` in `apps/studio-driver` on ceres (RapidOCR tests need the helper's venv).

- **1, 7, 8:** `screen-text.test.ts` runs the heater reader on `device-idle-slash.png` through RapidOCR at scale 1 and with the 2x Control crop, and expects four rows. A unit test feeds `25  / /0`.
- **1, 9:** `findSlotsOnScreen` on `device-idle-wide.png` (union of reads) gives A1 PETG, A2 PETG, A3 Empty, A4 Empty, Ext PLA, with points on the boxes. On `device-idle.png` (narrow) it gives A1 to A4 and no Ext. A slot name with no box gives none.
- **10:** the greyed test on the Load and Unload boxes of `device-idle-wide.png` says greyed. A box filled green or white says not greyed.
- **2, 3, 4, 5:** a fake helper that exposes the File menu only after a click, records clicks and actions, and fails the test on any action on a menu item. The import and delete use-case tests run against it with `presets-manager-filament.atspi.json` converted, including the case where the window opens with another preset ticked.
- **6:** a fake window at 1198x773 gets `fit` before the read. One at 1918x1050 does not.
- **11, 12, 13:** `server.test.ts` checks `/health` without Studio is 200 `missing`, and that the Linux StudioMissing fix does not contain "Mac". `desktop-helper.test.ts` checks that a replaced helper is asked again.
- **Live:** the handoff steps above. `/health` 10 times, with `jq .controls`.

## Interfaces and contracts

- Helper `{"op":"menu","path":["File","Import","Import Configs..."],"click":true}` → `{}`. With `"click": false` → `{ found: boolean }` and the menu closed again. The window is the main window.
- Helper `{"op":"fit","window_id":N,"width":1918,"height":1050}` → `{}`.
- Helper `{"op":"ocr","png":"…","crop":{"x":…,"y":…,"width":…,"height":…},"scale":2}` → the same lines as today, in window pixels.
- `findSlotsOnScreen(lines: ReadonlyArray<TextLine>): ReadonlyMap<SlotName, { at: Point; material: string }>`
- `isGreyed(png: Uint8Array, box: TextLine): boolean`
- `StudioBackend`: `{ printButton: "tree" | "screen"; fileChooser: "folder-panel" | "path"; slotFinder: "tree" | "screen"; zoomReads: boolean; startStudioFix: string }`

## Stop condition

If the spec is wrong or ambiguous, stop and report. Do not guess. Stop at once if Studio hangs again after a click (main thread in futex, AT-SPI calls time out), or if any real preset's `.json` changes.

## Open

- onesc: allow the live preset test in handoff 3? It writes one throwaway preset to the Bambu Cloud for a few minutes and deletes it through Studio, as the Mac test did on 2026-12-03.
- The `.info` of "ELEGOO TPU 95A 半透明" now has `updated_time = 1796395508` (it was 1796225859). Studio took that time from the cloud at its restart, and the JSON is unchanged. Something updated that preset in the cloud after 15:34. Was it the Mac driver's preset sync?
- `camera` reads `unknown` on Linux, because the panel shows "Non-live image." with a play button, not "Live" or "Video Stopped.". Count "Non-live image" as `stopped`? Small change, but outside this spec.
