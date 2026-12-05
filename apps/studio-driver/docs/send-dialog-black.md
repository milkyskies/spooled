# print-prepare finds, wakes and reads a black Send print job dialog (Linux)

**Status.** design, 2026-12-05. No code is in this commit. · **Owns.** the Linux backend from "Print plate clicked" to "Send print job dialog read", and how print-send and print-cancel find and close that dialog. · **Implementer.** a worker, after this spec. · **Follows** `print-prepare-slice.md` (PR #184).

## 1. Goal / intent

On 2026-12-05 12:26 to 12:31 JST, print-prepare sliced Holder v2, clicked Print plate, and Studio opened "Send print job". The driver never saw the window and failed after 248 s with NotConfirmed "Studio did not open the Send print job dialog after Print plate". The evidence folder `~/.local/state/spooled-studio-driver/evidence/2026-12-05T03-30-45.254Z-print-prepare/` holds only `main.png` (sliced, Print plate green). Evidence saves every on-screen titled window, so the helper's `windows` op (`_NET_CLIENT_LIST` plus `xwininfo` IsViewable and not `_NET_WM_STATE_HIDDEN`) did **not** report the dialog as an on-screen window titled "Send print job". The dialog was mapped (moss's `xwd -id` read it; `xwd` fails on an unmapped window) but stayed **black** for over 2 minutes, in root and `-id` captures. moss found it by name, ran `xdotool windowactivate --sync <id>` and `xdotool mousemove --window <id> 200 200`, and the next `xwd -id` showed it painted (`~/.local/state/spooled-studio-driver/send-dialog-calibration-notice-2026-12-05.png`, 700 × 660). Escape did not close it; `xdotool windowquit` is not a command of ceres's xdotool (it has only `windowclose`, which destroys the window, and `windowkill`, which kills Studio: never use either). A click on the title bar's close box at root (1299, 207) closed it.

So, on Linux only, the driver shall find the Send window **by name**, not through the client list; **wake** it (activate, move the pointer into it) and wait, bounded, until a capture is **not flat** before it reads it; and close it with the **window manager's close box**, not Escape. The dialog's calibration notice is information and must not fail the read. The Mac keeps every current path.

Why each part: name search because the client list missed this window; a flat-capture check because OCR of a black PNG returns nothing and looks like "no mapping", which hides the real fault; the close box because Escape is the only close the driver has today and it does not work here, which would also break print-cancel and the not-ready cleanup.

## 2. Acceptance criteria (EARS)

1. **Find by name.** On Linux, WHEN the driver looks for the Send dialog (print-prepare after Print plate, `refuseOpenDialogs`, print-send, print-cancel), it shall use `AppControls.namedWindows(pid, "Send print job")` and take the **mapped** result with the largest area. Unmapped results are ignored and never activated (Studio keeps a hidden Send dialog between prints).
2. **Flat check before OCR.** WHEN a capture of the Send window is flat (`isFlat`, §6), the driver shall not run OCR on it.
3. **Wake.** WHEN a capture is flat, the driver shall call `AppControls.revealWindow(pid, id)` at once, then again at most once per `settle` (1.5 s) while it stays flat. It shall click nothing and press no key in the dialog to wake it.
4. **Paint wait.** IF the Send window stays flat for `paintWait` (20 s) from its first flat capture, THEN print-prepare shall close it (criterion 6) and fail as NotConfirmed, `Studio's Send print job dialog stayed blank for 20 seconds after the driver raised it`, retry `safe`, with `detail.sendWindow` = `{ window_id, mapped, hidden, listed }`. The whole wait stays inside the existing `loadWait` (60 s) from the Print plate click; whichever ends first ends it.
5. **Painted.** WHEN a capture is not flat, the driver reads it exactly as today (`readyMapping`: syncing, printer, mapping), polling every `pollEvery` within `loadWait`.
6. **Close on Linux.** WHEN the driver closes the Send dialog on Linux (`closeSendDialog`: the not-ready path and print-cancel), it shall call `AppControls.closeBox(pid, id)` and send **no key**. It then waits `dialogWait` for `namedWindows` to show no mapped Send window; else the existing "stayed open" outcomes apply.
7. **Never seen.** IF no mapped Send window appears within `loadWait`, THEN the failure stays NotConfirmed "Studio did not open the Send print job dialog after Print plate", and `detail.windows` lists every window of the helper's `windows` op as `title#id on|off`, so the next miss shows what the list held.
8. **Calibration notice.** WHEN the painted dialog shows the notice "If the filament/nozzle of the main extruder hasn't changed, the last calibration value will be reused…" and its green "Don't show again", the mapping read from `fixtures/linux/send-calibration-notice.*` shall be `[{ filament: "PETG", slot: "A2" }]` (colour not asserted), `blockingStatus` none, `showsPrinter` true, `findSendButton` some. The driver never clicks "Don't show again".
9. **Mac unchanged.** On the Mac backend (`sendDialogWindow: "listed"`), print-prepare, print-send and print-cancel shall behave exactly as today: `findSendDialog` over `listWindows`, Escape to close, no call to `namedWindows`, `revealWindow` or `closeBox`. The Mac `AppControls` implementations of those three fail with `DriverError("… is Linux only")`, so a wrong gate fails loudly.
10. **Helper close box.** The helper's `close_box` clicks root point `(x + width − round(top / 2), y − round(top / 2))`, where x, y, width are the client window's absolute box from `xwininfo` and `top` is the third value of `_NET_FRAME_EXTENTS`. With no frame extents it fails with a HelperError and clicks nothing.

## 3. Files likely to change

- `src/domain/services/screen-text.ts`: add `isFlat(png)` (2).
- `src/domain/services/app-controls.ts`: add `NamedWindow`, `namedWindows`, `revealWindow`, `closeBox` (1, 3, 6).
- `src/domain/services/studio-backend.ts`: `sendDialogWindow: "listed" | "named"` (Mac listed, Linux named) (9).
- `src/domain/services/driver-timing.ts`: `paintWait: 20 s`; fake timing `paintWait: 100 ms` (4).
- `src/application/use-case/print-job.ts`: a backend-gated `findSendWindow`, `viewSendDialog` returning a `Flat` or `Painted` view, the wake loop in `preparePrint`, `closeSendDialog` by backend, `detail.windows` (1–7).
- `src/infrastructure/linux-desktop.ts`: the three AppControls methods over helper ops `named`, `reveal`, `close_box`.
- `src/infrastructure/system-events.ts`: the three methods fail `… is Linux only` (9).
- `linux/helper/studio_desktop.py`: ops `named`, `reveal`, `close_box`.
- `linux/helper/window_frame.py` (new, pure, no X): `close_box_point(box, extents)` and `parse_frame_extents(xprop_out)`. `linux/helper/test_window_frame.py` and `src/infrastructure/window-frame.test.ts` run it, as `test_menu_walk.py` / `menu-walk.test.ts` do.
- `src/test-support/fake-studio.ts`: Linux Send dialog behaviour (§5).
- `src/test-support/print-dialogs.ts` only if a flat shot helper fits there.
- `fixtures/linux/send-calibration-notice.png` (copy of moss's capture), `.ocr.json` (offline RapidOCR, see §5), `send-dialog-black.png` (synthetic, §5); a line each in `fixtures/linux/README.md`.
- `src/application/use-case/print-job.test.ts`, `src/domain/services/send-dialog.test.ts`, `src/domain/services/screen-text.test.ts`.
- `README.md` (studio-driver) and `linux/README.md`: one note each: Send dialog found by name, woken, closed with the close box; `windowquit` absent.

Do not touch other files without flagging it in the report.

## 4. Non-goals / constraints

- No HTTP or result-shape change. No new failure kinds.
- No change to slicing, loading, toast or grouping logic from #184. No change to `readMapping` beyond what the new fixture proves it already needs: if the real OCR does not give PETG → A2, **stop and report** with the `.ocr.json` (do not tune the reader in this handoff).
- Decided by moss on 2026-12-05 after the real OCR read the notice's slot as `A2~`: `readMapping` drops trailing dropdown-arrow characters (`~`, `v`, `V`, `⌄`, `˅`, `∨`, `>` and whitespace) from a slot label before the strict match, because each slot box ends in a painted arrow that RapidOCR can read as a character. The match stays strict otherwise. No 2x crop read in this change.
- Do not change the helper's `windows` op or `is_on_screen` semantics: other commands depend on them.
- Never `windowclose`, `windowkill`, `windowquit` or XKillClient. Never activate an unmapped window. No key presses to the Send dialog on Linux.
- Do not run anything on display :77, touch the live driver unit, or touch `~/src/spooled-studio-driver-linux-gaps`. Everything here is offline.
- Follow the existing style: Effect services, `Data.TaggedEnum`, comments that say why, no `any`.

## 5. Test plan

Write the failing tests first.

Fixtures (offline):

- `send-calibration-notice.png`: `cp ~/.local/state/spooled-studio-driver/send-dialog-calibration-notice-2026-12-05.png`. Its `.ocr.json`: RapidOCR 3.10.0 from `linux/helper/uv.lock` (`uv run` in **this** worktree's `linux/helper`), the same call as `read_text` at scale 1, boxes rounded to whole pixels, scores dropped, as `prepare-unsliced.ocr.json`.
- `send-dialog-black.png`: 700 × 660, every pixel rgb(0, 0, 0), written with pngjs by a one-off script (not committed). The README line says it is synthetic: no black capture was saved on 12-05.

Tests:

- `screen-text.test.ts`: `isFlat` true for `send-dialog-black.png` and for a 700 × 660 all-white PNG; false for `send-calibration-notice.png`, `prepare-unsliced.png` and `filament-grouping.png` (2).
- `send-dialog.test.ts`: on the notice fixture, mapping `[PETG → A2]`, `blockingStatus` none, `showsPrinter`, `findSendButton` (8).
- `window-frame.test.ts` / `test_window_frame.py`: box `{x: 609, y: 217, width: 700}` with extents `1, 1, 20, 1` → (1299, 207), the measured point; no extents → error (10).
- `print-job.test.ts` with the fake on the Linux backend. The fake gains: `sendListed: boolean` (whether `listWindows` reports the Send window; false reproduces 12-05), `sendFlatUntilReveals: number` (`Infinity` never paints), `sendHiddenStale: boolean` (an unmapped Send window in `namedWindows`), `escapeClosesSend: boolean` (false on Linux), and records `reveals: number[]` and `closeBoxes: number[]`.
  - Unlisted and black until 1 reveal: mapping read, `reveals` = [sendWindowId], no key, no click in the dialog until print-send (1, 2, 3, 5).
  - Black until 3 reveals: reveals spaced ≥ `settle`, then read (3).
  - Never paints: NotConfirmed blank message, retry safe, `detail.sendWindow`, `closeBoxes` = [sendWindowId], `keys` empty (4, 6).
  - Painted but not ready (other printer): PrinterRefused, `closeBoxes` = [sendWindowId], `keys` = []. This replaces the Linux test that asserted `["escape"]` (#184 criterion 13), whose intent (no key to the main window) still holds (6).
  - Stale unmapped Send window only: never revealed; NotConfirmed "did not open" with `detail.windows` (1, 7).
  - print-cancel on Linux: `closeBoxes` = [id], `keys` = []. print-send on Linux finds the unlisted dialog by name (1, 6).
  - The existing Mac tests pass unchanged, and one more asserts the Mac never calls the three new methods (9).

Command, from the worktree root: `cd apps/studio-driver && pnpm lint && pnpm typecheck && pnpm test`, then `mise run check:studio-driver`.

Live (moss's go only, not this handoff): L1 on the next real print, confirm the close box point and that `named` lists the dialog with `listed: false` or `hidden: true`; record which in `linux/README.md`.

## 6. Interfaces / contracts

```ts
// screen-text.ts. Samples a grid of at most 64 × 64 pixels; flat when ≥ 99 % of samples are
// within 12 per channel of the first sample. Black (unpainted Xvfb) and blank white both count.
isFlat(png: Uint8Array): boolean

// app-controls.ts
type NamedWindow = {
  readonly window_id: number
  readonly title: string
  readonly mapped: boolean   // xwininfo IsViewable
  readonly hidden: boolean   // _NET_WM_STATE_HIDDEN
  readonly listed: boolean   // in _NET_CLIENT_LIST
  readonly bounds: { readonly width: number; readonly height: number }
}
namedWindows(pid: number, title: string): Effect<ReadonlyArray<NamedWindow>, DriverFault>
revealWindow(pid: number, windowId: number): Effect<void, DriverFault>
closeBox(pid: number, windowId: number): Effect<void, DriverFault>

// studio-backend.ts
StudioBackendShape.sendDialogWindow: "listed" | "named"

// driver-timing.ts
DriverTiming.paintWait: Duration   // 20 s; fake 100 ms

// print-job.ts
type SendView = Data.TaggedEnum<{
  Flat: { readonly window: NamedWindow | StudioWindow }
  Painted: { readonly window: …; readonly lines: ReadonlyArray<TextLine>; readonly screenshot: Screenshot }
}>
```

Helper JSON ops (`studio_desktop.py`):

- `{"op": "named", "title": T}` → `xdotool search --name '^' + re.escape(T) + '$'` (exit 1 with no output means none: return `[]`); keep only ids whose title equals T exactly; each as `NamedWindow`. Needs no AT-SPI, so it is handled before `studio_app`.
- `{"op": "reveal", "window_id": N}` → `activate(N)`, then `xdotool mousemove --window N --sync 10 10` (the dialog's empty top-left margin). No click.
- `{"op": "close_box", "window_id": N}` → criterion 10, `xdotool mousemove --sync X Y click 1`.

Screenshots of the Send window keep using `CuaDriver.screenshot(id)` (the helper's `screenshot` takes any id from `find_window`; if `find_window` refuses an id not in `_NET_CLIENT_LIST`, let `screenshot` accept an id that `xwininfo` reports viewable, and say so in a comment).

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. In particular stop if: the notice fixture's OCR does not yield PETG → A2; `find_window` must change in a way that alters other ops; or any step would need display :77.
