# print-prepare slices an unsliced plate (Linux)

**Status.** design, 2026-12-05. onesc chose option 2 at 00:24: Studio on ceres slices the plate itself. · **Owns.** print-prepare on the Linux backend, from "open the file" to "Send print job dialog open". · **Implementer.** a worker, after this spec. No code is in this commit. · **Amended** 2026-12-05 to answer the six questions in `print-prepare-slice-questions.md`; this spec alone is enough to build from.

## Goal

Holder v2 failed three times on 2026-12-04 (17:34, 17:38, 17:48). The stored `print.gcode.3mf` holds its meshes as well as plate 1's G-code. Studio (`Plater.cpp`, `load_files`) opens a file as sliced on Preview only when it has **no model objects**, so this file opened on Prepare, not sliced, with Print plate grey. The driver clicked the grey, drawn Print plate and waited for a dialog that never came. Now, when the plate Studio opened is not sliced, the driver presses Slice plate, waits for the slice, and goes on to Print plate. Studio slices with the settings saved in the project. When the plate is already sliced, nothing changes.

The same work fixes two faults found on 2026-12-04:

- **Loading.** `loadStep` took Studio's "Loading..." progress window for a question and pressed its Cancel, which aborted the load (17:34, `fixtures/linux/loading.*`).
- **Customized Preset.** The note "The 3mf has following customized filament or printer presets … confirm that the G-codes within these presets are safe" (`fixtures/linux/customized-preset.*`) was never reached, because Loading came first in the window list. moss answered it by hand.

## What is known

- **M** = measured on ceres, **S** = read in Studio's source (GitHub master, 02.09.02.62), **U** = unverified.
- **M** After such a file loads, Studio shows an untitled toast, "Successfully synchronized Printer information" with "Continue to sync filaments" and Cancel, about 1 s after the load. It closes by itself about 4 s later (`printer-sync-toast.png`). **S** This toast comes from `try_sync_preset_with_connected_printer`, which writes talos's nozzle and AMS setup into the project. The window title stayed `print.gcode` with no `*`.
- **M S** On Linux, Slice plate always opens "Filament grouping" first on a two-nozzle printer (`MainFrame.cpp`, `try_pop_up_before_slice(..., force_pop_up = true)` under `__linux__`). The dialog shows the project's saved grouping (Custom: filament 1 on the main extruder, 2 on the auxiliary). OK slices and Cancel does not. Its title is in AT-SPI. Its OK and Cancel are drawn, and OCR reads them.
- **S** Slice plate switches Studio to the Preview tab. Print plate becomes enabled when the slice result is valid (`get_enable_print_status`).
- **M** Print plate and Slice plate are drawn, not in AT-SPI. Enabled, they are filled green. Greyed, Print plate is grey (`prepare-unsliced.png`).
- **S** The main window takes **Ctrl+Shift+G** as Print plate and Ctrl+R as slice. **U** At about 17:51 on 2026-12-04 a print of "holder" started on talos while the designer had clicked Slice plate on :77. No driver command ran, and the cause is not known.
- **M** onesc's hand run, 2026-12-05 00:28 (the print is running until about 05:22): Slice plate opened "Filament grouping" (Auto/Custom, OK/Cancel), and slicing went on only after OK. After Print plate, the Send print job dialog showed a calibration notice and mapped PETG to A2.
- **S** The notice is most likely the Flow Dynamics Calibration line of the Send dialog (`SelectMachine.cpp` `m_options_line_label`): "If the filament/nozzle of the main extruder hasn't changed, the last calibration value will be reused. The auxiliary extruder will use the system default value." It is information, not a PrePrintChecker status, so it does not stop a send. **U** Its place in the dialog. No Linux capture of the Send dialog exists yet.
- **U** What a failed slice shows on Linux, and how long Holder v2 takes to slice on ceres. Both are measured in live step L2.
- **M** RapidOCR (helper `read_text`, scale 1) on `prepare-unsliced.png` (1918 × 1050) reads "Slice plate" at x 1676, y 38, 77 × 21, and the print button as one word, "Printplate", at x 1817, y 37, 78 × 23. `labelKey` makes both match. The dominant colour in the Slice plate box is rgb(0, 174, 66), green; in the Print plate box rgb(107, 107, 107), grey. The canvas has text left of the window's middle ("Left nozzle only" at x 695, "area" at x 728), so "left of the middle" does not mean "in the sidebar".
- **M** RapidOCR on `filament-grouping.png` (582 × 329) reads "OK" at x 460, y 289 and "Cancel" at x 516, y 289, and "Au to" / "Custom" at the top.

## Acceptance criteria (EARS)

1. **Loading window.** While Studio shows a window titled "Loading...", the driver shall press nothing in it and shall keep waiting, within `loadWait`.
2. **Customized Preset.** When Studio shows "Customized Preset" or "Modified G-codes" during the load, the driver shall press its OK, found by OCR, and shall not tick "Don't show again". It shall then go on waiting for the load.
3. **Printer sync toast.** When an untitled window is on screen after the load, the driver shall press nothing in it. It shall wait until no untitled window has been on screen for `settle`, at most `dialogWait` × 3, before it reads the print buttons. It shall never press "Continue to sync filaments".
4. **Already sliced.** When the loaded plate shows Print plate filled green, print-prepare shall press Print plate as today and shall not press Slice plate. This rule wins over 6 and 7: when the plate is sliced, the slice button's label and `command.plate` are not checked here (the existing plate check of print-prepare still applies).
5. **Not sliced.** When the loaded plate shows Print plate not green and a line reading "Slice plate" filled green, the driver shall click Slice plate once.
6. **Wrong slice button.** If the plate is not sliced and the slice button reads anything other than "Slice plate" (for example "Slice all"), then print-prepare shall fail as BadRequest before it clicks anything.
7. **Plate.** If the plate is not sliced and `command.plate` is not 1, then print-prepare shall fail as BadRequest, `Studio opened plate 1 unsliced and the driver cannot pick plate N`, before it slices. Studio selects plate 1 when it opens a project with models.
8. **Filament grouping.** When "Filament grouping" opens after Slice plate, the driver shall click its OK, found by OCR, and shall touch nothing else in it: not Auto, not Custom, not the filament boxes, not the swap arrow.
   - **No OK.** If OCR reads no OK line (`labelKey` = "ok") in the dialog, the driver shall click its Cancel when OCR reads one (Cancel does not slice), then fail as ControlMissing, "Studio's Filament grouping dialog shows no OK", with `detail.dialog` set to the dialog's text (`dialogText`). If OCR reads no Cancel either, the driver shall press nothing and fail the same way.
   - **Wait.** The driver waits up to `dialogWait` after the Slice plate click for the dialog. If it does not open, the driver goes on to watch the plate (9 to 12) without it.
9. **Sliced.** The driver shall count the plate as sliced when Print plate is filled green on two reads in a row, `pollEvery` apart. Only then shall it press Print plate.
10. **Slice failed.** If, after Slice plate, `sliceStatus` reads `Idle` (Print plate grey, Slice plate green, no line matching `/slicing|\d+%/i`) for `sliceIdle` (5 s), then print-prepare shall fail as PrinterRefused, "Studio could not slice plate 1". Print plate shall not be pressed.
    - **Count.** The `sliceIdle` count starts at the first `Idle` read after the grouping dialog has closed (or, when no grouping dialog opened, after its `dialogWait` ran out). Any read that is not `Idle` resets the count; the next `Idle` read starts it again. `sliceWait` (12) runs from the Slice plate click and is not reset.
    - **Canvas.** `detail.canvas` holds the text of the main window's OCR lines, joined by `dialogText`, whose `x ≥ canvasLeft × screenshot width` and whose `y` is below the bottom of the "Slice plate" line (`y + height`). `canvasLeft = 0.27`, measured from `prepare-unsliced.png`, where the sidebar ends at about x 505 of 1918. The Linux backend fits the main window to 1918 × 1050, and the detail is for diagnosis only, so a fixed fraction is enough. Do not use "lines left of the middle": the canvas draws text there.
11. **Other dialog while slicing.** If any titled window other than "Filament grouping" or "Send print job" opens between Slice plate and Print plate, then the driver shall close it with Cancel, Close or No, in that order of preference, or OK only when it is the only button. print-prepare shall then fail as DialogOpen with the window's text.
12. **Timeout.** If the plate is not sliced within `sliceWait` (4 min), then print-prepare shall fail as NotConfirmed, `Studio did not finish slicing plate 1 within 240 seconds`, with retry `safe`. It shall press nothing more.
13. **Keys.** The driver shall send no key press to Studio's main window during print-prepare. Escape for a dialog goes to that dialog's window id.
    - `CuaDriver.pressKey(pid, key, windowId?)` and `hotkey(pid, keys, windowId?)` take an optional window id. `linux-desktop.ts` sends it as the helper's `window_id` on the `key` op (the helper then activates that window first). `cua-driver-cli.ts` ignores it: on the Mac the modal dialog is already the key window.
    - `closeSendDialog` passes the Send dialog's window id. It is the only key print-prepare sends. Other callers (`skip-objects`, `slot-feed`, `device-settings`) are not changed.
    - The fake keeps `keys: Array<string>` as it is, so the existing assertions hold, and adds `keyWindows: Array<number | undefined>`, pushed by `pressKey` and `hotkey` at the same index. Test 13 fails on any print-prepare entry whose window is `undefined` or the main window's id.
14. **Mac unchanged.** On the Mac backend print-prepare shall behave as today: a greyed Print plate fails as PrinterRefused, and nothing is sliced.
15. **Calibration notice.** When the Send print job dialog shows a calibration notice (any line matching `/calibrat/i` that is not a blocking status), print-prepare shall read the mapping as usual. The notice shall not count as a filament name or a slot, and shall not fail the command. If the notice sits within 4 slot heights above a slot box, `readMapping` shall skip lines longer than 40 characters as names.
16. **Timeouts fit.** A print-prepare that slices shall fit within the driver's `printTimeout` (8 min), and spooled's `prepareWindow` (9 min) shall be longer than it.
17. **Neither sliced nor ready.** Before it clicks anything, after the toast wait (3), print-prepare reads `sliceStatus` once. Studio does not slice on load by itself, so anything but `Sliced` (4) or `Idle` (5) is a fault, and the driver shall press nothing:
    - `Unknown`: fail as ControlMissing, "Studio shows neither Print plate nor Slice plate after loading the file".
    - `Slicing`: fail as NotConfirmed, "Studio shows plate 1 neither sliced nor ready to slice", with retry `safe`.
    - Both carry `detail.dialog` set to the main window's text (`dialogText` of its OCR lines).

## Files to change

- `src/application/use-case/print-job.ts`: in `loadStep`/`answerLoadDialog`, skip "Loading..." (1) and answer the preset notes (2). Add `waitForSyncToast` (3), `sliceIfNeeded` (4 to 12), and `answerGroupingDialog` (8). Gate the slicing on `StudioBackend.slicesUnslicedPlate`. Fail before any click on `Unknown` or `Slicing` (17). `closeSendDialog` passes the Send dialog's window id (13).
- `src/domain/services/screen-text.ts`: `isPaintedGreen(png, line)`, moved from `send-dialog.ts` `sendEnabled`, which then calls it. Also `findSliceButton(lines)` and `sliceStatus(lines, png): SliceStatus`.
- `src/domain/models/studio-window.ts`: `loadingTitle = /^Loading\.{3}$/u`, `groupingTitle = "Filament grouping"`, and `findToasts(windows, mainId)` for untitled on-screen windows.
- `src/domain/services/send-dialog.ts`: name candidates in `readMapping` skip notice lines (15).
- `src/domain/services/studio-backend.ts`: `slicesUnslicedPlate: boolean` (Linux true, Mac false).
- `src/domain/services/driver-timing.ts`: `sliceWait: 4 min`, `sliceIdle: 5 s`, and `printTimeout` from 3 to 8 min. In `fake-studio.ts` timing: `sliceWait: 200 ms`, `sliceIdle: 50 ms` (both below the fake's `printTimeout` of 2 s).
- `src/test-support/fake-studio.ts`: an unsliced load, the Loading window, the toast, the grouping dialog, and slice outcomes (see Test plan).
- `apps/api/src/application/use-case/start-print.ts`: `prepareWindow` from "3 minutes" to "9 minutes", with its comment ("…and may slice the plate").
- `apps/studio-driver/README.md`: "Starting a print" steps 5 and 6 and the Linux section.
- `src/domain/services/cua-driver.ts`: optional `windowId` on `pressKey` and `hotkey` (13).
- `src/infrastructure/linux-desktop.ts`: send that `windowId` as the helper's `window_id` on `key` (13).
- `src/infrastructure/cua-driver-cli.ts`: accept and ignore `windowId` (13).
- `fixtures/linux/prepare-unsliced.ocr.json`, `fixtures/linux/filament-grouping.ocr.json`: already committed with this amendment (test 1 and the grouping fixture). Do not regenerate.

## Non-goals

- No HTTP contract change. The print-prepare body, result and failure kinds stay the same.
- No slicing on the Mac. No change to print-send or print-cancel.
- No change to the project's settings: no grouping change, no "Continue to sync filaments", no preset edits. Studio's automatic printer sync (S above) is Studio's own and is not undone.
- No refusal of files with models in spooled's store step. The owner chose to slice instead.
- No keyboard shortcuts in the main window (criterion 13).

## Interfaces

```ts
type SliceStatus = Data.TaggedEnum<{
  Sliced: {}                                           // Print plate green
  Slicing: {}                                          // Slice plate not green, or a /slicing|\d+%/i line
  Idle: { readonly slice: TextLine }                   // Slice plate green, Print plate grey, no progress
  Unknown: {}                                          // neither button read
}>
sliceStatus(lines: ReadonlyArray<TextLine>, png: Uint8Array): SliceStatus
isPaintedGreen(png: Uint8Array, line: TextLine): boolean   // dominant colour g - r > 40 && g - b > 40
findSliceButton(lines): Option<TextLine>                   // labelKey in {"sliceplate", "sliceall"}
StudioBackendShape.slicesUnslicedPlate: boolean
DriverTiming.sliceWait: Duration                           // 4 min; fake 200 ms
DriverTiming.sliceIdle: Duration                           // 5 s;   fake 50 ms
canvasLeft = 0.27                                          // fraction of the window width (10)
CuaDriverShape.pressKey(pid: number, key: string, windowId?: number)
CuaDriverShape.hotkey(pid: number, keys: ReadonlyArray<string>, windowId?: number)
```

## Test plan

Tests first, from the evidence. Offline:

- `screen-text.test.ts`: on `fixtures/linux/prepare-unsliced.png` with `prepare-unsliced.ocr.json`, `sliceStatus` is `Idle` with `slice` the line at x 1676, y 38; `isPaintedGreen` is true for that line and false for "Printplate" (x 1817). `findSliceButton` finds "Slice plate". On `filament-grouping.ocr.json`, the OK line is found at x 460, y 289.
- `print-job.test.ts`, with the fake Studio:
  - Loading shown for 3 polls: nothing pressed, and prepare goes on (1).
  - Loading then Customized Preset: OK pressed once, and no click on "Don't show again" (2).
  - A toast for 2 polls: no click in it (3).
  - Already sliced: no Slice press (4).
  - Unsliced, then grouping, then 3 polls of Slicing, then Sliced: OK pressed in grouping, Print plate pressed once, and the Send dialog read (5, 8, 9).
  - "Slice all": BadRequest, no clicks (6).
  - Plate 2 unsliced: BadRequest, no Slice press (7).
  - Idle after slicing: PrinterRefused with `detail.canvas` (no line from x < 0.27 × width), Print plate never pressed (10).
  - Idle, then one Slicing read, then Idle: the count restarts, and the failure comes only after `sliceIdle` of unbroken Idle (10).
  - Sliced (Print plate green) with the slice button reading "Slice all": Print plate pressed, no BadRequest (4 over 6).
  - Grouping with no OK but a Cancel: Cancel pressed, ControlMissing with `detail.dialog`; with neither: no click, ControlMissing (8).
  - Before the click, `Unknown`: ControlMissing, no click; `Slicing`: NotConfirmed retry `safe`, no click (17).
  - A "Bambu Studio" dialog during slicing with OK and Cancel: Cancel pressed, DialogOpen (11).
  - Slicing forever: NotConfirmed after `sliceWait` (200 ms in the fake), Print plate never pressed (12).
  - Not ready on the Send dialog, so `closeSendDialog` runs: `keys` is `["escape"]` and `keyWindows` is the Send dialog's id, never `undefined` or the main window's id (13).
  - Mac backend with a grey Print plate: PrinterRefused, no Slice press (14).
- `send-dialog.test.ts`: `sendReadyShot.lines` plus the calibration notice lines, both below the boxes and directly above a slot. The mapping equals the one without the notice, and `blockingStatus` is none (15).
- Commands, from the worktree root:
  - `cd apps/studio-driver && pnpm lint && pnpm typecheck && pnpm test`
  - `mise run check:studio-driver`
  - `mise run check` (the API's `prepareWindow` change)

Offline OCR (done in this amendment, needs no display and no go): `prepare-unsliced.ocr.json` and `filament-grouping.ocr.json` were made with RapidOCR 3.10.0 from the helper's `uv.lock`, the same call as `read_text` at scale 1, boxes rounded to whole pixels and scores dropped, as the other `.ocr.json` fixtures. `prepare-unsliced.png` is the evidence `2026-12-04T15-20-44.102Z-print-prepare/main.png`. The former live step L1 is gone.

Live on ceres, only with moss's go (Studio was on hold on 2026-12-05):

- **L0, read only, needs no go.** The next time onesc opens the Send print job dialog by hand, capture that one window with `xwd -id <id> | linux/tools/window-png.py` and its OCR. Save it as `fixtures/linux/send-calibration-notice.*`, then rerun test 15 against it. The worker never opens that dialog itself.
- **L2.** Open Holder v2's file through the chooser and press Slice plate, then OK in grouping. Watch the windows every 250 ms and read the Device tab after. Record the slice time, the Preview with green Print plate (`fixtures/linux/preview-sliced.png`), and the window title. **Stop there.** Do not press Print plate and send no command to the driver.

## Stop condition

Stop and report, without guessing, if any of these happens:

- A Send print job dialog, or a job on talos's Device page ("Downloading", "Printing", a layer count), appears without the driver pressing Print plate. This is the 17:51 incident.
- The window title gains `*` after the sync or the slice, so the next print-prepare would meet the unsaved project prompt.
- The calibration notice changes the mapping read, or appears as a blocking status.
- Grouping shows a grouping other than the project's, or has no OK.
- Holder v2 takes longer than 4 min to slice.
- The spec is ambiguous.
