# Linux fixtures (ceres, Studio 2.9.2 flatpak, Xvfb :77)

Taken 2026-12-04 before sign-in, with `linux/tools/atspi-dump.py` and `xwd -id` through `linux/tools/window-png.py`. Each PNG is one window, never the whole screen.

- `home-signed-out.*`: the main window ("Untitled") on Home, not signed in.
- `device-signed-out.*`: the main window on the Device tab, no printer. Stop is in AT-SPI by description; Pause is not while greyed out.
- `login-signed-out.*`: the Login window right after Login/Register, nothing typed.
- `windows-signed-out.json`: top-level windows at that moment (id, title, position from `xwininfo`, size).

`*.atspi.json` is the raw AT-SPI dump: a list of apps, each with its windows as nested nodes `{role, name, description, states, extents: [x, y, w, h] on screen, actions, text, children}`. Extents of `-2147483648` mean the node is not on screen. - `device-idle.*`: the main window on the Device tab, signed in, talos idle after a finished print, taken 2026-12-04 in handoff 3 after only the Device tab was pressed. Pause and Stop are push buttons described "Pause" and "Stop", disabled. The AMS slots, Load and Unload are not in AT-SPI. The Camera panel shows a still ("Non-live image") with a play button, which reads as camera `unknown`.

- `device-idle-wide.png`: the same page with the main window set to 1918x1050 for a moment on 2026-12-04 (the session's default is 1198x773). Only at this width does Studio show Ext, Unload and Load. Unload and Load are greyed out (fill rgb 206,206,206, text 144,144,144), with no slot selected.
- `device-idle-slash.png`: the page at 1198x773 where RapidOCR read the left nozzle row as `25  / /0`, the case that made `temperatures` read `missing`.
- `presets-manager-filament.*`: File > Batch Preset Management on its Filament presets tab, opened by clicking the menu item, with a throwaway preset "spooled probe delete me" loaded from files (removed afterwards). The row checkboxes are unnamed `toggle button` nodes, each followed by a `label` that carries the preset's name; a ticked box has the state `checked`. Delete is a panel whose description is its disabled tooltip.

- `device-slot-set-a2.*`: the main window at 1918x1050 on 2026-12-04 at 17:21, black PETG in A2 (selected) and white PETG in A3, saved as evidence of the first two live slot-sets on A2 (the driver's and spooled's web). Clicking A2's box only selected it; Materials Setting opens from the pencil, painted 21 px below the centre of the material's name. The `.ocr.json` is the union of the scale 1 read and the 2x crops.

Still to take: the Device page while printing.

Print-prepare evidence, 2026-12-04, Holder v2 (`print.gcode.3mf` that holds its meshes as well as plate 1's G-code). See `docs/print-prepare-slice.md`.

- `loading.*`: Studio's "Loading..." progress window while it reads the file. Its only button is Cancel, which aborts the load. Evidence of the 17:34 print-prepare, which pressed it.
- `customized-preset.*`: the "Customized Preset" note ("Please confirm that the G-codes within these presets are safe…") with a "Don't show again" box and a drawn OK. The OK button has no name in AT-SPI.
- `prepare-unsliced.*`: the main window after the file loaded: Prepare tab, plate 1 not sliced, "Slice plate" green, "Print plate" grey. Evidence of the 17:38 and 17:48 print-prepares.
- `printer-sync-toast.png`: the untitled toast "Successfully synchronized Printer information." with "Continue to sync filaments" and Cancel, which Studio shows about 1 s after such a file loads and closes by itself about 4 s later.
- `filament-grouping.*`: "Filament grouping", which Studio on Linux always shows before it slices on a two-nozzle printer. Custom is selected, as the project saved it (filament 1 on the main extruder, 2 on the auxiliary). OK and Cancel are drawn.

`prepare-unsliced.ocr.json` and `filament-grouping.ocr.json` were read offline on 2026-12-05 from these PNGs with RapidOCR 3.10.0 (the helper's `uv.lock`, as `read_text` at scale 1), boxes rounded to whole pixels and scores dropped. RapidOCR reads the print button as one word, "Printplate". `prepare-unsliced.png` is the evidence folder `2026-12-04T15-20-44.102Z-print-prepare/main.png`.

Send print job evidence, 2026-12-05. See `docs/send-dialog-black.md`.

- `send-calibration-notice.*`: the Send print job dialog (700 × 660) after moss raised it with `xdotool windowactivate` and a pointer move, Holder v2 on talos, PETG on the main nozzle mapped to A2, with the Flow Dynamics Calibration notice and its "Don't show again". Copied from `~/.local/state/spooled-studio-driver/send-dialog-calibration-notice-2026-12-05.png`. The `.ocr.json` was read offline as `prepare-unsliced.ocr.json` was; RapidOCR reads the slot with its dropdown arrow as `A2~`.
- `send-dialog-black.png`: synthetic, 700 × 660, every pixel rgb(0, 0, 0), written with pngjs. No black capture of the dialog was saved on 12-05; it stands for the dialog as Xvfb showed it before it was raised.

Stop and dialog evidence, 2026-12-06. See `docs/dialogs-after-stop.md`. Each `.ocr.json` was read offline from its PNG with RapidOCR 3.10.0 (the helper's `uv.lock`, as `read_text` at scale 1), boxes rounded to whole pixels and scores dropped.

- `cancel-print.*`: Studio's answer to Stop on Linux, "Cancel print", "Are you sure you want to stop this print?" with Yes and No drawn and no AT-SPI buttons. From the evidence folder `2026-12-06T14-47-37.117Z-print-prepare/Cancel_print.png`.
- `task-canceled.*`: the "Error" window "The task was canceled. [0300-400C 234906]" Studio showed after the stop, with no buttons. From `2026-12-06T14-59-30.279Z-print-prepare/Error.png`.
- `load-failed.*`: the "Bambu Studio error" window "Loading of a model file failed." with OK, Studio's answer to a 3MF whose `model_settings.config` was not valid XML. From `2026-12-11T07-41-14.354Z-print-prepare/Bambu_Studio_error.png`. Lines read by the helper's RapidOCR.
- `no-geometry.*`: the "Warning" window "The file does not contain any geometry data." with Yes, which follows `load-failed`. From `2026-12-11T07-41-55.612Z-print-prepare/main.png`, where the driver had taken it for the main window.
- `unsaved-prompt.*`: the unsaved project prompt "Bambu Studio - Save", painted, with Remember my choice, Yes, No and Cancel on one row. From `2026-12-06T05-29-43.082Z-print-prepare/Bambu_Studio_-_Save.png`.
- `unsaved-prompt-black.*`: the same prompt black. RapidOCR read nothing in it, so its `.ocr.json` is an empty list. From `2026-12-06T15-00-03.989Z-print-prepare/Bambu_Studio_-_Save.png`.
