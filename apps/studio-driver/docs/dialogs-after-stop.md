# Stop answers its confirmation, and every command clears the dialogs a stop leaves behind (Linux)

**Status.** design, 2026-12-07. No code is in this commit. · **Owns.** the stop confirmation, the "task was canceled" message, the wake step for the unsaved project prompt, and one shared guard that runs before every command touches Studio. · **Implementer.** a sonnet worker, after this spec. · **Follows** `unsaved-changes-dialog.md` (PR #205) and `send-dialog-black.md`. · **Issue.** https://github.com/milkyskies/spooled/issues/206

## 1. Goal

Three failures on 2026-12-06 (JST), one cause each, all read from the journal and the evidence folders under `~/.local/state/spooled-studio-driver/evidence/`.

1. **23:16 and 23:17, stop: NotConfirmed "Studio didn't get the command through", twice.** On Linux Studio answers Stop with a window titled **"Cancel print"** ("Are you sure you want to stop this print?", drawn Yes / No, no AT-SPI buttons: `2026-12-06T14-47-37.117Z-print-prepare/Cancel_print.tree.md`). `answerConfirmation` in `press-control.ts` waits only for a window titled `infoDialogTitle` ("Bambu Studio info", the Mac title). It found none in `dialogWait` (3 s), returned success, and the driver logged nothing. spooled's api then waited 20 s for a printer report and failed with `notThrough` (`apps/api/src/application/use-case/send-printer-command.ts:31`). `refuseOpenDialog` has the same title filter, so the second stop pressed Stop with the first dialog still open. The dialog was still open at 23:47, when print-prepare refused it.
2. **23:59:30, print-prepare: DialogOpen "Studio already shows a dialog: Error".** After the stop, Studio showed a window titled **"Error"**, "The task was canceled. [0300-400C 234906]", 350 × 276, no buttons painted and none in the tree (`2026-12-06T14-59-30.279Z-print-prepare/`). `refuseOpenDialogs` refuses every titled dialog, so a harmless message blocked the print. Escape closed it by hand.
3. **00:00:14, print-prepare: DialogOpen "unsaved project prompt shows no No button".** The project `* benchy-petg-white-elegoo-profile` was the driver's own, so the #205 ownership rule held. The prompt **"Bambu Studio - Save" was black**: `main.png` and `Bambu_Studio_-_Save.png` of `2026-12-06T15-00-03.989Z-print-prepare/` show it unpainted, and RapidOCR logged "The text detection result is empty" at 00:00:03.986, 3 ms before the failure. `answerOpenDialog` reads the dialog once with `readWindow`, has no flat check and no wake, and the AT-SPI tree holds no Yes / No / Cancel (one AXButton, the checkbox). So `findLine(/^no$/)` found nothing, `press(/^cancel$/)` also found nothing, and the message "so the driver cancelled it" is false: nothing was clicked. A second "Error" window, 350 × 94 and also black, sat on top of the prompt. Its size differs from the 23:59 one, so it is a new window. What it said is **unknown**.

The painted prompt from earlier the same day (`2026-12-06T05-29-43.082Z-print-prepare/Bambu_Studio_-_Save.png`, 707 × 128) shows Remember my choice, Yes, No and Cancel on one row, with No at about (548, 104). OCR reads it when it is painted.

So: the stop answers "Cancel print" with Yes and checks that the printer left printing. Every dialog read on Linux gets the flat check and the wake that the Send dialog already has. One guard, run before any command acts, closes a short list of dialogs known to be harmless and still refuses every other dialog.

## 2. Acceptance criteria

1. WHEN the driver presses Stop, it SHALL wait `dialogWait` for any on-screen titled window that is not the main window and not "Send print job" (`findOtherDialogs`), not only "Bambu Studio info".
2. WHEN that window is painted and its OCR text contains a Yes or Stop button beside a No or Cancel button (`answerDialog(lines, "stop")` returns Confirm), the driver SHALL click that button, then wait `dialogWait` for the window to go.
3. WHEN the stop confirmation is gone, the driver SHALL re-read the Device page every `pollEvery` for up to `stopWait` (15 s) until it shows no enabled Stop button. IF Stop is still enabled after `stopWait`, THEN it SHALL fail as NotConfirmed "Studio still shows the print running after the driver answered Yes to Cancel print", retry `safe`.
4. WHEN the driver presses Pause, Resume, Load or Unload, criteria 1 and 2 SHALL apply with that verb. Criterion 3 applies to Stop only.
5. WHEN `refuseOpenDialog` (press-control) runs, it SHALL see every dialog `findOtherDialogs` returns, so a lingering "Cancel print" blocks a second Stop as DialogOpen.
6. WHEN the driver reads any dialog on Linux (the stop confirmation, the unsaved prompt, any dialog in the guard), and the capture `isFlat`, it SHALL call `revealWindow` at once and then at most once per `settle`, run no OCR on a flat capture, and give the window `paintWait` (20 s) to paint. IF it stays flat, THEN it SHALL fail as NotConfirmed "Studio's <title> dialog stayed blank for 20 seconds after the driver raised it", retry `safe`, with `detail.dialog` = `{ title, window_id }`. It SHALL click nothing in a flat window.
7. WHEN the unsaved prompt is painted and criterion 3 of `unsaved-changes-dialog.md` holds, the driver SHALL click No, as today.
8. WHEN the unsaved prompt fails, the message SHALL say what the driver did: "…, so the driver cancelled it" only when a Cancel click was made, and "…, and the driver could not find Cancel either" otherwise.
9. WHEN a command starts (the guard, before `refuseOpenDialogs` and `refuseOpenDialog`), the driver SHALL read each on-screen dialog through criterion 6. WHEN its title is "Error" and its text matches `/the task was canceled/i`, it SHALL close it: Escape to that window id, then if it stays for `dialogWait`, `closeBox`. It SHALL then list windows again and repeat, at most 5 times.
10. WHEN a dialog in the guard is not on the harmless list, the driver SHALL leave it open and the refusal SHALL stay exactly as today (DialogOpen, the title and text).
11. WHEN the driver closes a harmless dialog, it SHALL log one INFO line with the title and text, and add `detail.dismissed` (a list of `title: text`) to the command's result or failure.
12. WHEN an "Error" dialog appears while a project opens (`loadStep`, the chooser wait), the driver SHALL run the same harmless check before it treats the window as an unknown dialog. A harmless one is closed and the open goes on.
13. On the Mac backend, criteria 6 and 9 SHALL not change behaviour: no `isFlat` gate, Escape closes a harmless dialog, no `revealWindow` or `closeBox` call.

## 3. Files

- `src/domain/services/harmless-dialogs.ts` (new): the list and `isHarmless(title, text)`. One entry today: title "Error", text `/the task was canceled/i`. A comment per entry: where it was seen and why it is safe.
- `src/application/use-case/dialog-view.ts` (new): `viewDialog`, the flat check and wake loop for any window (criterion 6). Move the generic part out of the Send dialog's `viewSendDialog`; the Send path calls it.
- `src/application/use-case/clear-harmless.ts` (new): `clearHarmlessDialogs(pid, main)` (criteria 9 to 11).
- `src/application/use-case/press-control.ts`: `answerConfirmation` and `refuseOpenDialog` use `findOtherDialogs` and `viewDialog`; the stop check (1 to 5).
- `src/application/use-case/print-job.ts`: `answerOpenDialog` reads through `viewDialog`, honest message (6 to 8, 12); `refuseOpenDialogs` calls the guard first (9).
- `src/application/use-case/skip-objects.ts`: call the guard before its refusal (9).
- `src/infrastructure/linux-print-files.ts`: the chooser wait sends an "Error" through the harmless check (12).
- `src/domain/services/driver-timing.ts`: `stopWait: 15 s`; fake `stopWait: 200 ms`.
- `src/test-support/fake-studio.ts`, `print-dialogs.ts`: the dialogs below.
- Fixtures, copied from the evidence, each with an offline RapidOCR `.ocr.json` made as in `send-dialog-black.md` §5, and a line in `fixtures/linux/README.md`:
  - `linux/cancel-print.png` from `2026-12-06T14-47-37.117Z-print-prepare/Cancel_print.png`
  - `linux/task-canceled.png` from `2026-12-06T14-59-30.279Z-print-prepare/Error.png`
  - `linux/unsaved-prompt.png` from `2026-12-06T05-29-43.082Z-print-prepare/Bambu_Studio_-_Save.png`
  - `linux/unsaved-prompt-black.png` from `2026-12-06T15-00-03.989Z-print-prepare/Bambu_Studio_-_Save.png`
- Tests beside each file. README "Commands" note: stop answers Cancel print; the harmless list.

Do not touch other files without flagging it.

## 4. Non-goals

- No change to spooled's api, the 20 s report wait, or the result shapes. No new failure kinds.
- Never close a dialog that is not on the harmless list. Never press Yes in the unsaved prompt, never tick "Remember my choice.", never press "Don't show again".
- No keyboard answer for Yes or No. Escape is only for a harmless dialog.
- No `windowclose`, `windowkill`, `windowquit` or XKillClient.
- Do not guess what the black 00:00 "Error" said. If the guard meets it again it is read after it paints; an unknown text stays a refusal.
- Do not change the helper's `windows` op or `is_on_screen`.
- Offline only: no display :77, no live driver unit, no `/api/printer` call.

## 5. Test plan

Write the failing tests first. The fake gains: a dialog list with `title`, `shot`, `flatUntilReveals`, `escapeCloses`, `closeBoxCloses`, `appearsAfter` (a press or a load), and a Device page whose Stop button turns disabled after the Yes click or never.

- `screen-text.test.ts`: `answerDialog(cancel-print lines, "stop")` is Confirm on Yes; `isFlat` true for `unsaved-prompt-black.png`, false for the other three fixtures.
- `harmless-dialogs.test.ts`: `task-canceled` lines with title "Error" are harmless; title "Error" with other text is not; the same text under another title is not (9, 10).
- `press-control` tests (in `submit-command.test.ts` where stop lives today): "Cancel print" appears, Yes is clicked at the fixture's Yes, the window goes, Stop turns disabled: success (1, 2, 3). Stop stays enabled: NotConfirmed, retry safe (3). A lingering "Cancel print" before Stop: DialogOpen, no press (5). Black confirmation that paints after one reveal: Yes clicked (6). Mac backend with "Bambu Studio info": unchanged (13).
- `print-job.test.ts`: black unsaved prompt that paints after 2 reveals: No clicked, open goes on (6, 7). Never paints: NotConfirmed blank, no click, `detail.dialog` (6). Painted prompt with no Cancel line: message says Cancel was not found (8). A "task was canceled" Error before print-prepare: Escape, gone, print-prepare goes on, `detail.dismissed` (9, 11). Escape ignored: `closeBox`, then goes on (9). An Error with other text: DialogOpen as today, no key, no click (10). A harmless Error on top of the unsaved prompt during the open: closed, then No (12).
- `linux-print-files.test.ts`: a harmless Error during the chooser wait is closed and the wait resumes (12).

```
cd ~/src/spooled-dialogs-after-stop/apps/studio-driver
bunx --bun vitest run
pnpm typecheck && pnpm lint
mise run check:studio-driver
```

Live, on moss's go only and not in this handoff: the next real stop, watch for Yes on "Cancel print" and the Error being closed by the next command.

## 6. Interfaces

```ts
// harmless-dialogs.ts
export type HarmlessDialog = { readonly title: string; readonly text: RegExp; readonly seen: string }
export const harmlessDialogs: ReadonlyArray<HarmlessDialog>
export const isHarmless: (title: string, text: string) => boolean

// dialog-view.ts. Linux: flat check and wake within paintWait. Mac: one plain read.
export type DialogView = Data.TaggedEnum<{
  Painted: { readonly window: StudioWindow; readonly lines: ReadonlyArray<TextLine>; readonly screenshot: Screenshot }
  Blank: { readonly window: StudioWindow; readonly flatFor: Duration.Duration }
}>
export const viewDialog: (pid: number, window: StudioWindow) =>
  Effect.Effect<DialogView, DriverError, CuaDriver | TextReader | AppControls | StudioBackend | DriverTiming>

// clear-harmless.ts. Returns "title: text" for each dialog it closed; leaves the rest for the refusal.
export const clearHarmlessDialogs: (pid: number, main: StudioWindow) =>
  Effect.Effect<ReadonlyArray<string>, DriverFailure, CuaDriver | TextReader | AppControls | StudioBackend | DriverTiming>

// driver-timing.ts
DriverTiming.stopWait: Duration   // 15 s; fake 200 ms
```

A Blank view of a dialog the driver must answer fails as criterion 6. A Blank view in the guard also fails as criterion 6, because a dialog nobody can read cannot be judged harmless.

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. Stop in particular if the offline OCR of `cancel-print.png` does not give a Yes line and a No line, if `task-canceled.png` gives no "task was canceled" text, or if any step needs display :77.
