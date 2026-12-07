# Skip objects finds Parts Skip as a panel, and fails safely on a dialog it does not know (Linux)

**Status.** design, 2026-12-07. No code is in this commit. · **Owns.** how the Studio driver finds and presses Parts Skip, what it does with the window that opens, and the fake Studio's printing Device page. · **Implementer.** a sonnet worker, after this spec. · **Follows** [skip an object](control/skip-object.md), which owns the feature; this file owns only the fix. · **Fault.** err-7, 2026-12-07 15:25 JST.

## 1. Goal

A skip-objects command during a real running print failed with "Studio's Device page shows no Parts Skip button". The driver had never seen the real control: the fake Studio's printing tree was made by hand and marked UNVERIFIED.

The real Linux tree of that moment (Studio 2.9.2 on ceres, layer 12 of 113, "Printing") shows the control beside Pause and Stop, under the Printing Progress panel:

| Index | Role | Help | Actions |
|---|---|---|---|
| 51 | AXGroup | Parts Skip | none |
| 52 | AXButton | Pause | click |
| 53 | AXButton | Stop | click |

The skip use case asks `findButton` for "Parts Skip", and `findButton` accepts only AXButton. Studio paints Parts Skip on a plain wx panel, which the Linux helper writes as AXGroup. So the driver never found it. The screenshot of the moment shows the icon (two arrows in a circle) left of the orange Pause bars, drawn in full colour.

The fix has three parts:

1. Find Parts Skip as a button or, failing that, as a panel described "Parts Skip".
2. Press it with the existing press. The helper already clicks the centre of an element's on-screen extents when the element has no AT-SPI action (the way the Device tab, also a panel, is pressed today). No new click path is needed.
3. Treat the window that opens as unverified. The driver goes on only when it recognises the Skip Objects dialog exactly as the skip spec describes it. Anything else fails with evidence, and the driver presses no control it does not recognise.

## 2. Decisions

**D1. Finding.** A new domain function finds a pressable control by label: the first AXButton whose title or help matches (what `findButton` does now), else the first AXGroup with an index whose title or help matches. A button wins, so the Mac's hand-made AXButton shape still works. Matching is by label, never by position or index.

**D2. Pressing.** The driver presses the found element by its index through `CuaDriver.pressElement`, as it does now. On Linux the helper falls back to a pointer click at the centre of the panel's extents. The driver does not compute coordinates itself, and it does not read the screenshot for the icon.

**D3. Greyed out.** The Linux helper writes DISABLED only for button-like roles, never for panels, so the driver cannot read whether Parts Skip is greyed. The existing DISABLED check stays (it still covers the Mac and a future helper). On Linux a greyed Parts Skip shows up as "nothing opened" after the press (D4).

**D4. After the press, one wait that ends on the first new window.** Before the press, the driver notes the ids of the windows already on screen (the preflight already refuses any open dialog). After the press it waits up to the dialog wait for the first on-screen window that is not the main window and was not there before; a Skip Objects window then gets up to the load wait to load. Then exactly one of these holds:

| Outcome | What the driver does | Failure |
|---|---|---|
| No new window within the dialog wait | Nothing more. Nothing is open to close | NotConfirmed: "Studio opened no window when the driver pressed Parts Skip. Studio greys Parts Skip until the print is past its preparation, and the Linux tree cannot show that" |
| A new window whose title is not "Skip Objects" | Reads its text (the existing dialog read, which may wake a black window but clicks nothing), and leaves it open. No key, no click | DialogOpen: "Studio opened ⟨title⟩ instead of Skip Objects when the driver pressed Parts Skip", the dialog's text, fix "Read the dialog in Studio and close it by hand, then send the skip again" |
| A "Skip Objects" window that reads as Listed or LoadFailed within the load wait | Goes on exactly as today | As today |
| A "Skip Objects" window that still shows "Loading ..." when the load wait ends | Closes it (D5) | NotConfirmed, as today: "Studio's Skip Objects dialog did not load the plate's objects" |
| A "Skip Objects" window that, when the load wait ends, shows none of: "Loading ...", the load-failed text, a Skip AXButton | Captures evidence first, then closes it (D5) | ControlMissing: "Studio's Skip Objects dialog shows nothing the driver recognises", with the evidence paths, the dialog's text read from the screen, and whether it closed |

The same rule holds at each later step that waits for a window: the confirmation must be a "Skip Objects" window with a Continue AXButton and the exact text "Skipping N objects."; anything else fails, as today, and Continue is never pressed for other text.

**D5. Closing.** The driver closes only windows titled "Skip Objects", and only with Escape sent to that window by its id (today's Escape is sent without a window id, which on Linux goes to whatever window has focus). PartSkipDialog is a wx dialog, so Escape is its Cancel (read in Studio's source, not seen live). It then waits the dialog wait for the window to go and puts `closed: yes` or `closed: no` in the failure detail. It never presses a button or the close box of a Skip Objects window, and never sends anything to a window with any other title.

**D6. Evidence before closing.** The command's normal evidence is saved after the failure, so it would miss a dialog the driver already closed. For the unrecognised Skip Objects case (D4, last row), the use case calls `Evidence.capture` before Escape and adds its entries to the failure detail with the prefix `dialog-` (for example `dialog-tree-…`, `dialog-screenshot-…`, `dialog-evidence`), so they never collide with the entries the settle step adds afterwards. For the other-window case nothing is closed, so the settle step's evidence shows it.

**D7. Fixture.** The fake Studio's printing Device page becomes the real tree: `.evidence-err7/main.tree.md` copied byte for byte to `apps/studio-driver/fixtures/linux/device-printing-skip.tree.md`. It holds no personal data (model name "finger", times, temperatures). The screenshot is not committed. The hand-made `apps/studio-driver/fixtures/device-printing-skip.tree.md` is deleted. `deviceSkipTree` reads the new file, `skipButtonIndex` becomes 51, and the comment says the tree was seen on 2026-12-07 during a real print. The Skip Objects dialog tree and the confirmation tree in the fake stay hand-made, and their comments keep saying UNVERIFIED, now naming that the Device page's Parts Skip is verified and the dialog is not.

## 3. Acceptance criteria

1. With the real tree, a skip of two of four hooks presses element 51, ticks the two rows, presses Skip, answers the confirmation and succeeds (the existing happy path, now on the real tree).
2. A tree with neither an AXButton nor an AXGroup labelled "Parts Skip" fails with PrinterRefused "Studio's Device page shows no Parts Skip button", and nothing is pressed (existing message kept).
3. A tree where an AXButton and an AXGroup both say "Parts Skip" presses the AXButton.
4. The existing greyed test (DISABLED added to the Parts Skip line) still refuses without pressing.
5. A press of Parts Skip that opens nothing fails with NotConfirmed and the D4 message, and no key is sent.
6. A press that opens a window with another title fails with DialogOpen naming the title; that window is still open afterwards, and no key or press reached it.
7. A Skip Objects window with an unrecognised tree fails with ControlMissing; the failure detail holds `dialog-` evidence entries captured while the window was still open, and `closed: yes`; Escape went to that window's id.
8. Every Escape the skip use case sends carries the Skip Objects window's id.
9. The Pause, Resume, Stop and slot tests that use other device trees still pass unchanged.
10. `mise run check` passes.

## 4. Files to change

- `apps/studio-driver/src/domain/models/ax-element.ts`: add `findControl`.
- `apps/studio-driver/src/domain/models/ax-element.test.ts`: tests for `findControl` (button wins, group found, group without index skipped, no match).
- `apps/studio-driver/src/domain/services/skip-dialog.ts`: the Skip Objects reading gains an `Unrecognised` case (D4); fix the comment on `skipButtonLabel` to say Studio exposes it on Linux as a panel with that description.
- `apps/studio-driver/src/application/use-case/skip-objects.ts`: use `findControl`; the post-press wait of D4; evidence before closing (D6); Escape by window id (D5).
- `apps/studio-driver/src/application/use-case/skip-objects.test.ts`: the new tests of section 6.
- `apps/studio-driver/src/test-support/fake-studio.ts`: D7, plus the fake's Parts Skip press outcome (section 5).
- `apps/studio-driver/fixtures/linux/device-printing-skip.tree.md`: new, the real tree.
- `apps/studio-driver/fixtures/device-printing-skip.tree.md`: delete.
- `docs/specs/control/skip-object.md`: in "The Studio route", step 1 says Studio exposes Parts Skip on Linux as a panel described "Parts Skip" with no action, seen on 2026-12-07, and the driver presses it by a click at its centre; the Status line and "How we know it works" say Parts Skip was seen on a real print, while the dialog, its rows and the confirmation are still unseen.

Nothing in `linux/helper/` changes.

## 5. Interfaces

In `ax-element.ts`:

```ts
// A control Studio labels by title or tooltip: a button, else a panel. Studio on Linux paints some controls, such as Parts Skip, on plain panels.
export const findControl: (
	elements: ReadonlyArray<AxElement>,
	label: string,
) => Option.Option<AxElement>
```

In `skip-dialog.ts`, the dialog reading becomes:

```ts
export type SkipDialog = Data.TaggedEnum<{
	Loading: object // "Loading ..." is shown
	LoadFailed: { readonly text: string }
	Listed: { rows; selected; skip } // unchanged
	// None of "Loading ...", the load-failed text or a Skip button. Also what a window reads in its first moment before AT-SPI fills it, so it is final only when the load wait ends.
	Unrecognised: { readonly texts: ReadonlyArray<string> }
}>
```

`readSkipDialog` returns Loading only when the loading text is present, and Unrecognised when none of the three is.

In `skip-objects.ts`, one private step replaces the bare `waitFor(findLoadedDialog …)`:

```ts
type Opened = Data.TaggedEnum<{
	Nothing: object
	Other: { readonly window: StudioWindow }
	Skip: { readonly window: StudioWindow; readonly dialog: SkipDialog } // last read when the wait ended
}>

const awaitOpened: (
	pid: number,
	mainWindowId: number,
	before: ReadonlySet<number>, // window ids on screen before the press
) => Effect.Effect<Opened, DriverError, CuaDriver | DriverTiming>
```

It polls the window list. The first new on-screen window that is not the main window decides: another title returns Other at once; "Skip Objects" is read until Listed or LoadFailed, or until the load wait ends, and returns Skip with the last read. No window within the dialog wait returns Nothing. `closeSkipWindows` takes each window and sends `pressKey(pid, "escape", window.window_id)`, then waits for it to go and answers whether all went. The use case gains `Evidence` in its requirements.

In `fake-studio.ts`, the existing `skipLoads: "listed" | "failed" | "never"` gains `"unrecognised"` (a Skip Objects tree with one static text and no Skip button), and a new field `partsSkipOpens: "dialog" | "nothing" | "other"` (default "dialog"; "other" shows a window titled "Print Options" with one static text). The fake records the keys it receives with their window ids, so tests can assert where Escape went and that none went to the other window.

## 6. Test plan

New or changed tests, all against the fake Studio, none touching a real Studio:

1. `ax-element.test.ts`: `findControl` finds the AXGroup "Parts Skip" at index 51 in the real tree; prefers an AXButton with the same label; ignores a group without an index; returns none for an absent label.
2. `skip-objects.test.ts`, existing tests now on the real tree, with the press asserted on index 51.
3. New: "a press of Parts Skip that opens nothing fails as NotConfirmed and sends no key".
4. New: "a window with another title is left open and the skip fails as DialogOpen".
5. New: "an unrecognised Skip Objects dialog is captured before it is closed by its window id".
6. New: "every Escape the skip sends names a Skip Objects window" (run over the failing cases: other names, never loads, a tick box that does not take, a confirmation that would stop the print).

Exact commands, from the worktree root:

```sh
cd apps/studio-driver && bunx --bun vitest run src/domain/models/ax-element.test.ts src/application/use-case/skip-objects.test.ts
cd apps/studio-driver && bun run typecheck && bun run lint && bun run test
mise run check
```

`mise run check` needs Postgres up (`mise run db:up`); if it is down, say so in the report rather than skipping it.

**Live check (owner only, not the worker).** On the next print with several objects, the owner sends a skip from the phone and watches Studio on display :77. The failure detail or the success tells whether the dialog, its rows and the confirmation match the fake. Until then they stay unverified.

## 7. Non-goals

- Verifying or changing the Skip Objects dialog's tree, its rows, its Skip button or the confirmation. They stay as Studio's source describes them, and D4 is how the driver survives them being different.
- Making the Linux helper write DISABLED for panels, or any other helper change.
- Finding Parts Skip by OCR or by its position on screen.
- Closing a dialog of another title, by any means.
- The API, the web sheet, retries, and timing values.
- The Mac driver beyond keeping its AXButton shape working.

## 8. Stop condition

Stop when the criteria of section 3 hold, the three commands of section 6 pass, and one commit on `fix/skip-objects-axgroup` holds the change (never `.evidence-err7/`). Do not push or open a pull request unless asked.

Stop early and report, without working around it, if:

- the fake Studio cannot serve the real tree without changes to how it models the other Device-page commands (for example the camera or slot reads need OCR fixtures for this tree that do not exist);
- any test outside the skip, ax-element and fake-Studio files has to change in meaning to pass;
- the design needs the driver to press, click or send a key to anything other than Parts Skip, the rows, Skip, Continue, or Escape to a Skip Objects window.

Never touch the real Studio, never restart the driver, and never run a live skip.

## 9. Open

- Whether to close an unknown dialog that opens after Parts Skip. This design leaves it open, so the next Pause or Stop from the phone is refused with "Studio already shows a dialog" until the owner closes it in Studio, unless the harmless-dialog rules know it. The owner decides whether that trade is right during a print.
- Whether Studio greys Parts Skip in a way AT-SPI can see (a panel state). If so, the helper could write DISABLED for this panel and the driver could refuse before pressing. Needs an AT-SPI dump of a print still preparing.

## Sources

- `.evidence-err7/main.tree.md` and `.evidence-err7/main.png` (local only, not committed): the Device page at 15:25 on 2026-12-07.
- spooled: `apps/studio-driver/src/domain/models/ax-element.ts`, `apps/studio-driver/src/domain/services/skip-dialog.ts`, `apps/studio-driver/src/application/use-case/skip-objects.ts`, `apps/studio-driver/src/application/use-case/open-device-page.ts` (the Device tab pressed as a panel), `apps/studio-driver/src/application/use-case/submit-command.ts` (evidence saved after a failure), `apps/studio-driver/linux/helper/studio_desktop.py` (press: action, else a click at the centre of the extents), `apps/studio-driver/linux/helper/ax_tree.py` (DISABLED only for button-like roles), `apps/studio-driver/src/test-support/fake-studio.ts`.
- Bambu Studio on GitHub: src/slic3r/GUI/StatusPanel.cpp, src/slic3r/GUI/PartSkipDialog.cpp.
