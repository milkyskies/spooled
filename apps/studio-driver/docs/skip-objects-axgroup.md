# skip-objects finds Parts Skip as a panel, and closes any dialog its press opens after saving evidence (Linux)

**Status.** design, 2026-12-07. No code is in this commit. · **Owns.** how the driver finds and presses Parts Skip, what it does with the window that press opens, and the fake Studio's printing Device page. · **Implementer.** a sonnet worker, after this spec. · **Follows** `dialogs-after-stop.md` (PR #207) and the feature spec `docs/specs/control/skip-object.md`. · **Fault.** err-7, 2026-12-07 15:25 JST. · **Decisions** by moss, 2026-12-07.

## 1. Goal / intent

**err-7, 15:25, skip-objects: PrinterRefused "Studio's Device page shows no Parts Skip button".** A real print was running (layer 12 of 113, "Printing"). The tree of that moment (`.evidence-err7/main.tree.md`, local only, not committed) shows the control beside Pause and Stop under Printing Progress:

```
- [51] AXGroup help="Parts Skip"
- [52] AXButton help="Pause" actions=[click]
- [53] AXButton help="Stop" actions=[click]
```

`skip-objects.ts` asks `findButton(elements, "Parts Skip")`, and `findButton` accepts only AXButton. Studio paints Parts Skip on a plain wx panel, which the helper writes as AXGroup with no action. The screenshot shows the icon in full colour left of Pause, so it was enabled. The fake Studio's printing tree (`fixtures/device-printing-skip.tree.md`) was made by hand with an AXButton and marked UNVERIFIED, so the tests passed.

So:

1. **Find.** Parts Skip is the first AXButton whose title or help is "Parts Skip", else the first indexed AXGroup with that title or help. By label, never by position. A button wins, so the Mac shape still works.
2. **Press.** By index through `CuaDriver.pressElement`, as today. The helper's `press` (`linux/helper/studio_desktop.py`) already clicks the centre of an element's extents when it has no AT-SPI action; the Device tab, also a panel, is pressed this way. No new click path, no coordinates in TypeScript, no OCR.
3. **Greyed out.** `ax_tree.py` writes DISABLED only for button-like roles, never for panels, so the driver cannot read a greyed Parts Skip on Linux. The existing DISABLED check stays. A greyed press shows up as "no window opened" (criterion 5). No AT-SPI dump is taken for this (moss).
4. **What opens is unverified.** The Skip Objects dialog, its rows, its Skip button and the confirmation are still only read from Studio's source. A window that opens right after our press is ours. The driver goes on only with a Skip Objects dialog it recognises exactly. Any other window, or a Skip Objects dialog it does not recognise, is captured (screenshot and tree of every window) while still open, then closed with Escape sent to that window only, and the skip fails. Pause and Stop from the phone must keep working during the print, so the driver never leaves its own dialog open (moss).
5. **Escape only, by window id.** Today `closeSkipWindows` sends Escape without a window id, which on Linux goes to whichever window has focus. Every Escape of the skip names its window. The driver never clicks a button or the close box of a window it does not recognise. A wx dialog takes Escape as Cancel (Studio's source; not seen live for these dialogs).
6. **Evidence before closing.** `submit-command.ts` saves evidence after the failure, which would miss a closed dialog. So the use case calls `Evidence.capture` before Escape and adds its entries to the failure detail prefixed `dialog-`, which never collides with the entries the settle step adds.
7. **Fixture.** The real tree becomes the fake's printing Device page. The Skip Objects dialog and confirmation trees in the fake stay hand-made and UNVERIFIED.

## 2. Acceptance criteria

1. WHEN the Device page lists an indexed AXGroup with help "Parts Skip" and no such AXButton, the driver SHALL press that group's index.
2. WHEN both an AXButton and an AXGroup say "Parts Skip", the driver SHALL press the AXButton.
3. WHEN neither is listed, the driver SHALL fail with PrinterRefused "Studio's Device page shows no Parts Skip button" and press nothing (message unchanged).
4. WHEN the Parts Skip element is DISABLED, the driver SHALL refuse as today and press nothing.
5. WHEN no new on-screen window appears within `dialogWait` after the press, the driver SHALL fail with NotConfirmed "Studio opened no window when the driver pressed Parts Skip. Studio greys Parts Skip until the print is past its preparation, and the Linux tree cannot show that", and send no key.
6. WHEN a new window whose title is not "Skip Objects" appears after the press, the driver SHALL read its text (`viewDialog`, which clicks nothing), capture evidence, send Escape to that window's id only, wait `dialogWait` for it to go, and fail with DialogOpen "Studio opened ⟨title⟩ when the driver pressed Parts Skip, and the driver closed it" (or "…, and it stayed open after Escape"), with the dialog's text, `closed: yes|no` and the `dialog-` evidence in the detail.
7. WHEN a "Skip Objects" window reads as Listed or LoadFailed within `loadWait`, the driver SHALL go on as today.
8. WHEN a "Skip Objects" window still shows "Loading ..." at the end of `loadWait`, the driver SHALL close it by its window id and fail with NotConfirmed "Studio's Skip Objects dialog did not load the plate's objects" (as today).
9. WHEN a "Skip Objects" window shows none of "Loading ...", the load-failed text and a Skip AXButton at the end of `loadWait`, the driver SHALL capture evidence, close it by its window id, and fail with ControlMissing "Studio's Skip Objects dialog shows nothing the driver recognises", with its OCR text, `closed: yes|no` and the `dialog-` evidence.
10. WHEN the driver waits for the confirmation and any window other than a "Skip Objects" window with a Continue AXButton and the exact text "Skipping N objects." appears, the driver SHALL press nothing in it; a new window of another title is handled as criterion 6.
11. Every Escape the skip use case sends SHALL carry a window id, and only of a window that appeared after the driver's own press in this command.
12. Pause, Resume, Stop, slot and print tests on other trees SHALL pass unchanged.

## 3. Files likely to change

- `src/domain/models/ax-element.ts`: add `findControl`.
- `src/domain/models/ax-element.test.ts`: `findControl` tests.
- `src/domain/services/skip-dialog.ts`: add the `Unrecognised` case; `Loading` only when the loading text is present; the `skipButtonLabel` comment says Linux exposes it as a panel with that description.
- `src/application/use-case/skip-objects.ts`: `findControl`; `awaitOpened`; `closeOpened` (evidence, then Escape by id); every close by window id; `Evidence` in the requirements.
- `src/application/use-case/skip-objects.test.ts`: tests of section 5.
- `src/test-support/fake-studio.ts`: real tree, `skipButtonIndex` 51, the new fake fields, key log with window ids.
- `fixtures/linux/device-printing-skip.tree.md`: new, `.evidence-err7/main.tree.md` byte for byte (no personal data: model name "finger", times, temperatures). The PNG is not committed.
- `fixtures/device-printing-skip.tree.md`: delete.
- `docs/specs/control/skip-object.md`: "The Studio route" step 1 says Linux exposes Parts Skip as a panel described "Parts Skip" with no action, seen 2026-12-07, pressed by a click at its centre, and that any other window the press opens is captured and closed; Status and "How we know it works" say Parts Skip was seen on a real print and the dialog, rows and confirmation are still unseen; the edge case table gains "Parts Skip opens another window".

## 4. Non-goals

- Verifying or changing the Skip Objects dialog's tree, rows, Skip button or confirmation.
- Any change in `linux/helper/`, including DISABLED for panels.
- An AT-SPI dump of a preparing print.
- Finding Parts Skip by OCR or position; computing click coordinates in TypeScript.
- Closing any window with a click, or a window that was open before the press.
- The api, the web sheet, retries and timing values.
- Offline only: no display :77, no live driver, no real Studio, no restart of the driver unit.

## 5. Test plan

Write the failing tests first. The fake gains `partsSkipOpens: "dialog" | "nothing" | "other"` (default "dialog"; "other" shows a window titled "Print Options" with one static text, closed by Escape unless `otherIgnoresEscape`), `skipLoads` gains `"unrecognised"` (a Skip Objects tree with one static text and no Skip button), and a log of every key with its window id.

- `ax-element.test.ts`: on the real tree, `findControl(…, "Parts Skip")` is index 51; an AXButton with the same label wins; a group without an index is skipped; an absent label is none (1, 2, 3).
- `skip-objects.test.ts`: the existing tests on the real tree, the happy path asserting the press on 51 (1, 7); greyed (4); no Parts Skip (3).
- New: opens nothing: NotConfirmed, empty key log (5).
- New: opens "Print Options": DialogOpen with the title, `closed: yes`, `dialog-` evidence captured while it was open, Escape logged with its id, no press in it (6, 11). With `otherIgnoresEscape`: same failure, `closed: no`, no other key or press (6).
- New: unrecognised Skip Objects: ControlMissing, `dialog-` evidence captured before the Escape, Escape by its id (9, 11).
- Never loads: NotConfirmed, Escape by id (8, 11).
- Over the failing cases (other names, tick box that does not take, a confirmation that would stop the print): every logged key names a Skip Objects window (11).

```
cd ~/src/spooled-skip-objects-group/apps/studio-driver
bunx --bun vitest run
pnpm typecheck && pnpm lint
mise run check:studio-driver
```

Live, on moss's go only and not in this handoff: the next print with several objects, a skip from the phone, Studio watched on display :77. Its success or its `dialog-` evidence tells whether the dialog matches the fake.

## 6. Interfaces

```ts
// ax-element.ts. A control Studio labels by title or tooltip: a button, else a panel.
export const findControl: (elements: ReadonlyArray<AxElement>, label: string) => Option.Option<AxElement>

// skip-dialog.ts
export type SkipDialog = Data.TaggedEnum<{
  Loading: object                                   // "Loading ..." is shown
  LoadFailed: { readonly text: string }
  Listed: { readonly rows: ReadonlyArray<SkipRow>; readonly selected: Option.Option<number>; readonly skip: AxElement }
  // None of the three. Also a window's first moment before AT-SPI fills it, so final only when loadWait ends.
  Unrecognised: { readonly texts: ReadonlyArray<string> }
}>

// skip-objects.ts, private
type Opened = Data.TaggedEnum<{
  Nothing: object
  Other: { readonly window: StudioWindow }
  Skip: { readonly window: StudioWindow; readonly dialog: SkipDialog }   // last read when the wait ended
}>
// Polls listWindows. The first on-screen window not in `before` and not the main window decides:
// another title returns Other at once; "Skip Objects" is read until Listed or LoadFailed or loadWait ends.
// No such window within dialogWait returns Nothing.
const awaitOpened: (pid: number, mainWindowId: number, before: ReadonlySet<number>) =>
  Effect.Effect<Opened, DriverError, CuaDriver | DriverTiming>
// Evidence.capture, prefixed "dialog-", then pressKey(pid, "escape", window.window_id), then waits dialogWait.
const closeOpened: (pid: number, window: StudioWindow) =>
  Effect.Effect<{ readonly closed: boolean; readonly detail: FailureDetail }, DriverError, CuaDriver | DriverTiming | Evidence>
```

`before` is the set of window ids on screen just before the press. The preflight's refusal of an open dialog stays as it is.

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. Stop in particular if the fake cannot serve the real tree without changing how other Device-page commands are modelled (for example missing OCR fixtures for the camera or slot reads), if a test outside the skip, ax-element and fake-Studio files has to change meaning, or if any step needs a key, click or press other than Parts Skip, the rows, Skip, Continue, or Escape to a window that appeared after the driver's own press. Done when section 5 passes and one commit on `fix/skip-objects-axgroup` holds the change, without `.evidence-err7/`. Do not push or open a pull request.
