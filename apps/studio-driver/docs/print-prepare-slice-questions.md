# Questions on print-prepare-slice.md

**Status.** answered, 2026-12-05, in `print-prepare-slice.md` itself. Each item below names the section that holds its answer. · **From.** the implementer of `print-prepare-slice.md`, who stopped before writing code. · **For.** the spec's author, to answer in the spec.

No code, tests or fixtures were written. No live step (L0, L1, L2) was run, and Studio on ceres (:77) was not touched. Each item gives the problem, then the implementer's proposed answer. The proposal is not built until the spec takes it or replaces it.

## 1. Criterion 10's 5 s cannot be tested with the fake's `sliceWait`

**Answered.** Taken. Criterion 10 (Count), Interfaces `DriverTiming.sliceIdle`, Files to change (`driver-timing.ts`). The Idle count starts only after grouping has closed, and the fake's `sliceWait` is 200 ms.

**Problem.** Criterion 10 fails the slice as PrinterRefused after 5 s of Idle (Slice plate green, Print plate grey, no `/slicing|\d+%/i` line). The test plan sets `sliceWait` to 2 s in the fake. In the fake, criterion 12's NotConfirmed fires at 2 s, before 5 s of Idle can pass. So the test "Idle after slicing: PrinterRefused with `detail.canvas`" cannot pass. `DriverTiming` in Interfaces has no field for the 5 s, so the fake cannot shorten it.

**Proposed answer.** Add `DriverTiming.sliceIdle: Duration`: 5 s for real and 50 ms in the fake. Idle counts from the first Idle read after Slice plate was clicked. Any read that is not Idle starts the count again.

## 2. Criterion 13 needs a window id on key presses

**Answered.** Taken. Criterion 13, Interfaces, Files to change. The fake keeps `keys` and adds `keyWindows`, so existing tests hold.

**Problem.** Criterion 13 says that Escape for a dialog goes to that dialog's window id, and test 13 needs a recorder that fails on a `key` op against the main window. `CuaDriver.pressKey(pid, key)` and `hotkey(pid, keys)` take no window id. The Linux helper takes `window_id` on `key`, but `linux-desktop.ts` never sends it. So the driver cannot address a dialog, and the fake cannot tell main-window keys from others. print-prepare already sends a key with no window: `closeSendDialog` presses Escape on the notReady path. "Files to change" does not list `cua-driver.ts`, `linux-desktop.ts` or `cua-driver-cli.ts`.

**Proposed answer.** Add an optional window id: `pressKey(pid, key, windowId?)`, and the same for `hotkey`. `linux-desktop.ts` passes it as the helper's `window_id`. `cua-driver-cli.ts` ignores it on the Mac, where the modal dialog is the key window already. `closeSendDialog` passes the Send dialog's window id. The fake records `{ key, windowId }`, and test 13 fails on any entry with no window id or with `mainWindowId`. Add the three files to "Files to change".

## 3. Criterion 10's "sidebar's right edge" has no definition

**Answered.** The fixed fraction: `canvasLeft = 0.27`, lines also below the Slice plate line. Criterion 10 (Canvas). The largest-x rule is rejected: the canvas text "Left nozzle only" sits at x 695, left of the middle.

**Problem.** `detail.canvas` holds the OCR text "at window x > the sidebar's right edge". The spec does not say how to find that edge. In `fixtures/linux/prepare-unsliced.png` (1918 px wide) the sidebar ends at about x = 505, but no line or measure is named.

**Proposed answer.** Take the sidebar's right edge as the largest `x + width` of the lines left of the window's middle whose `y` is below the tab bar (below the "Slice plate" line). If no such line exists, use half the window width. A simpler choice is also acceptable: a fixed fraction of the window width (505 / 1918 ≈ 0.26). The detail is only for diagnosis, so either one is good enough.

## 4. No rule for Print plate grey and Slice plate not green before the click

**Answered.** Taken. New criterion 17, and its test in the Test plan.

**Problem.** Criterion 5 covers Print plate grey with Slice plate green (`Idle`). Before the driver clicks anything, `sliceStatus` can also give `Slicing` (Slice plate grey or a progress line) or `Unknown` (neither button read). The spec does not say what print-prepare does then. Studio does not slice on load by itself, so these are faults.

**Proposed answer.** Fail and press nothing:

- `Unknown`: ControlMissing, "Studio shows neither Print plate nor Slice plate after loading the file".
- `Slicing`: NotConfirmed, "Studio shows plate 1 neither sliced nor ready to slice", with retry `safe`.

Both carry `detail.dialog` set to the main window's text.

## 5. Two small gaps: "Slice all" on a sliced plate, and Filament grouping with no OK

**Answered.** 5a taken: criteria 4 and 6. 5b taken: criterion 8 (No OK), with the dialog wait added.

**5a. Problem.** Criterion 6 fails "Slice all" before any click. Criterion 4 presses Print plate when it is green. The spec does not say which wins when Print plate is green and the slice button reads "Slice all".

**Proposed answer.** Criterion 4 wins. The slice button's label is checked only when the plate is not sliced. A sliced plate never needs the slice button.

**5b. Problem.** Criterion 8 clicks OK in Filament grouping. The stop condition lists "Grouping … has no OK" for the live run, but the spec does not say what the code does.

**Proposed answer.** Click Cancel when OCR reads it. Cancel does not slice. Then fail as ControlMissing, "Studio's Filament grouping dialog shows no OK", with `detail.dialog` set to the dialog's text. If OCR reads no Cancel either, press nothing and fail the same way.

## 6. Test 1 needs L1's OCR, and L1 was skipped

**Answered.** OCR was run offline and committed with the amendment; L1 is removed. Test plan (Offline OCR paragraph and the `screen-text.test.ts` item) and What is known. The measured boxes differ a little from the hand measure: Slice plate x 1676, Print plate read as "Printplate" at x 1817.

**Problem.** The first offline test (`screen-text.test.ts`) runs `sliceStatus` on `fixtures/linux/prepare-unsliced.png` "with its OCR". No `prepare-unsliced.ocr.json` exists. L1 makes it with the helper's `ocr` op, and this run was told to skip L1. The PNG is already a fixture, so L1 for this file does not touch Studio. The same is true of `filament-grouping.png`.

**Proposed answer.** Move L1 out of the live steps. The implementer runs RapidOCR (the helper's `read_text`, in a `uv sync` venv in the worktree) on the two fixture PNGs and commits `prepare-unsliced.ocr.json` and `filament-grouping.ocr.json`. This needs no display and no go. If the owner wants no OCR run at all, the test uses two lines measured by hand from the PNG ("Slice plate" at about x 1666–1770, y 38–60; "Print plate" at about x 1806–1912, y 38–60). Those lines are marked as hand-measured until L1 runs.
