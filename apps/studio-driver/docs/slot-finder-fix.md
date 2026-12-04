# Spec: find the slot for slot-set from the accessibility tree

Status: design, waiting for the owner's approval. Written 2026-12-04 by the design agent (Opus). Do not build before approval.

## Diagnosis

Job `01a23ef4-f497-77c3-beeb-aae82660835a` (slot-set, A3, spool `01a22a22-…`) failed at 2026-12-04 02:49 UTC with `ControlMissing: Studio's Device tab shows no slot named A3`. Studio showed A3. Evidence: `minerva:/Users/onesc/Library/Logs/spooled-studio-driver-evidence/2026-12-04T02-49-37.592Z-slot-set/`, saved here as `fixtures/device-slots.tree.md` (the tree, unchanged) and `fixtures/device-slots.ocr.json` (the Mac's `bin/ocr` run on `main.png`, 2984×1858 px, 2 px per point). The Mac ran `6707b40`, which is origin/main.

- **Cause confirmed, mechanism different.** `findSlotLabel` (`slot-set.ts:35`) needs an OCR line equal to "A3". Studio draws A1–A4 inside a round refresh icon. Vision does not read them with extra glyphs: it returns **no line at all** for A1, A2, A3 or A4. It reads "Ext", the materials ("PETG", "PLA") and "Empty". A looser OCR match cannot fix this.
- **The health check hides it.** `controls.slots` is `found` when OCR finds "A1" or "Ext". It found "Ext", so `/health` said slots were found.
- **The reporter is wrong about Load.** slot-load and slot-unload use `findSlotButton` (`slot-feed.ts:14`) on the tree, not `findSlotLabel`. They are not affected.
- **The AMS panel is a web view.** The tree lists each AMS slot twice: `[77] AXButton "A3"` is the name (its press re-reads the RFID, never press it), `[79] AXButton "A3 PETG"` is the slot. An empty slot's second button is the name alone (`[73] "A1"`). Ext is `AXStaticText "Ext"` then `[85] AXButton "Ext PLA"`. The pencil has no element and no frame: cua-driver's tree carries no positions.
- **Measured pencil.** In `main.png` the A3 pencil centre is (2140, 1210) px; A3's "PETG" OCR line centre is (2136, 1163). The Ext pencil is (2650, 1210); "PLA" centre (2643, 1167). The pencil sits **22 points** (±2) below the material text's centre, at its x. The icon is 10×12 points. Empty slots (A1, A4) show no pencil.

## 1. Goal

slot-set fails on every AMS slot because it looks for the slot's name with OCR, and Vision cannot read the name. Find the slot from the accessibility tree, as Load and Unload already do, select it with an accessibility press, and click its pencil at a point measured from the real Device tab: 22 points below the slot's material text, matched to the slot by the tree. Fix the health check the same way, and save the OCR lines with every failure's evidence so the next screen-reading failure can be diagnosed without re-running OCR.

## 2. Acceptance criteria

1. WHEN slot-set runs for A3 on the Device tab of `fixtures/device-slots.tree.md` and `.ocr.json`, the driver presses tree element 79 (`"A3 PETG"`), then clicks the pencil point computed from the second "PETG" line by x (its centre (2136, 1163) plus 22 points at 2 px per point: click (2136, 1207)), and opens AMS Materials Setting.
2. WHEN slot-set runs for A2, the driver uses the first "PETG" line by x; for Ext, the one "PLA" line.
3. The driver SHALL never press a slot's name button (the first `AXButton "A<n>"`) and never click the name's place.
4. WHEN the tree lists no button for the slot, slot-set fails as ControlMissing with message `Studio's Device tab shows no slot <slot>` and detail `slots` listing the slot buttons it saw, without any press.
5. WHEN the slot's button title is the name alone (an empty slot), slot-set fails as PrinterRefused, message `Studio shows <slot> empty and offers no pencil for it`, fix `Put a spool in <slot>, then set it again`, without any press.
6. WHEN the screenshot holds a different number of lines equal to the slot's material than the tree has slots with that material, slot-set fails as ControlMissing, message `Studio's Device tab lists <n> <material> slots but its screenshot shows <m>`, detail `read` with the screen's text, without clicking the pencil.
7. WHEN `/health` runs on that Device tab, `controls.slots` is `found` when the tree has a slot button for A1 or Ext, and `missing` when it has neither, whatever OCR reads.
8. WHEN any command fails and evidence is saved, each saved window also gets `<name>.ocr.json` (the TextReader's lines, tab-indented JSON) and the answer's detail carries its path as `ocr` (main) or `ocr <title>`. WHEN OCR fails, detail carries `missing ocr …` and the capture still succeeds.
9. slot-load and slot-unload behave as before (their existing tests pass unchanged).

## 3. Files to change

- `src/domain/services/ams-slots.ts` (new): `findSlotButton` (moved from `slot-feed.ts`), `amsSlots`, `findPencilLine`, `pencilBelowMaterial`.
- `src/application/use-case/slot-feed.ts`: import `findSlotButton` from the new file; no behaviour change.
- `src/application/use-case/slot-set.ts`: new find-select-pencil steps in `setSlot`; delete `findSlotLabel`, `slotBodyBelowName`, `pencilBelowName`; rename `belowName` to `pointBelow` (same body).
- `src/application/use-case/check-studio.ts`: `slots` from the tree (AC 7). `findControls` keeps its signature; `lines` may become unused there only if nothing else needs it.
- `src/infrastructure/folder-evidence.ts`, `src/studio-live.ts`: OCR file in evidence (AC 8); provide `TextReader` to `FolderEvidenceLive`.
- `src/test-support/fake-studio.ts`: replace the made-up `deviceSlotsShot` with one built from `fixtures/device-slots.*`; its tree is `device-slots.tree.md`; `pressElement` on a slot button selects that slot; `clickAt` at the pencil point of the selected slot opens the setting; a press of a name button records `refreshedSlots`.
- Tests: `slot-set.test.ts` (its health test at line 152 covers `slots`), new `src/domain/services/ams-slots.test.ts`, new `src/infrastructure/folder-evidence.test.ts`.
- `README.md`: slot-set steps 2–3, the `slots` health line, the UNVERIFIED note (offset now measured from a screenshot; the click is still untested).
- `fixtures/device-slots.tree.md`, `fixtures/device-slots.ocr.json`: already committed with this spec. Do not edit them.

Do not touch other files without flagging it in your report.

## 4. Non-goals / constraints

- No OCR fuzzing of slot names, no image matching of the refresh icon, no new cua-driver tools (`page` and DOM queries are out).
- One AMS plus Ext, the panel as talos shows it. Two AMS units are out of scope; the count check in AC 6 makes them fail safe.
- No change to the AMS Materials Setting and Select Filament steps after the pencil.
- Follow the repo's Effect style (`Option`, `Effect.gen`, tagged failures from `failure.ts`, no throw, no try/catch, no `as` casts).
- Never press a Studio button or call slot-set on the real Mac while building or testing. The printer is real.

## 5. Test plan

Write the failing tests first: AC 1 against the new fixtures fails on main today with exactly the reported message.

| AC      | Test                                                                                                                                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1, 2, 3 | `slot-set.test.ts`: "sets A3 from the real Device tab: presses the slot, not its name, and clicks its pencil" (assert pressed index 79, click point, `refreshedSlots` empty, `slotsSent`); same for A2 and Ext. `ams-slots.test.ts`: `findPencilLine` picks the 2nd PETG for A3, 1st for A2, PLA for Ext. |
| 4       | `slot-set.test.ts`: a tree without A3's buttons → ControlMissing, no press, no click.                                                                                                                                                                                                                     |
| 5       | `slot-set.test.ts`: A1 → PrinterRefused, no press.                                                                                                                                                                                                                                                        |
| 6       | `ams-slots.test.ts` and `slot-set.test.ts`: OCR lines with one "PETG" removed → ControlMissing, no pencil click.                                                                                                                                                                                          |
| 7       | `slot-set.test.ts` health test: real tree with OCR lines emptied → `slots: "found"`; tree without slot buttons → `missing`.                                                                                                                                                                               |
| 8       | `folder-evidence.test.ts`: fake CuaDriver and TextReader, temp folder; `main.ocr.json` written and named in detail; failing TextReader → `missing ocr`, capture succeeds.                                                                                                                                 |
| 9       | `slot-feed.test.ts` unchanged and green.                                                                                                                                                                                                                                                                  |

Commands, from the repo root:

```sh
cd apps/studio-driver
pnpm test -- src/domain/services/ams-slots.test.ts src/application/use-case/slot-set.test.ts src/application/use-case/slot-feed.test.ts src/infrastructure/folder-evidence.test.ts
pnpm test && pnpm typecheck && pnpm lint
cd ../.. && mise run check
```

## 6. Interfaces

```ts
// src/domain/services/ams-slots.ts
export type AmsSlot = {
	readonly slot: SlotName
	readonly button: number // tree index of the slot itself, never its name
	readonly material: Option.Option<string> // "PETG" from "A3 PETG"; none when empty
}
// Tree order, which is left to right on screen: A1..A4, then Ext.
export const amsSlots: (elements: ReadonlyArray<AxElement>) => ReadonlyArray<AmsSlot>
export const findSlotButton: (elements: ReadonlyArray<AxElement>, slot: SlotName) => Option.Option<number> // unchanged behaviour
// The OCR line of the slot's material: the k-th line (by x) whose collapsed, case-folded text equals the material,
// where k is the slot's place among tree slots with that material. Left when the counts differ.
export const findPencilLine: (
	lines: ReadonlyArray<TextLine>,
	slots: ReadonlyArray<AmsSlot>,
	target: AmsSlot,
) => Result.Result<TextLine, { readonly wanted: number; readonly seen: number }> // effect's Result (Effect 4 has no Either)
// Measured on talos's Device tab, 2026-12-04: the pencil's centre is 22 points below the material's centre.
export const pencilBelowMaterial = 22
```

`setSlot` order: preset check → `openDevicePage` → `keepCameraStopped` → re-read elements → `amsSlots` / target (AC 4, 5) → `pressElement(target.button)` → settle → `readWindow` → `findPencilLine` (AC 6) → `clickAt(pointBelow(line, screenshot, main.bounds.width, pencilBelowMaterial))` → existing steps from `waitForWindow(settingTitle)`.

## 7. Deploy to the Mac (after the PR is merged and the owner says so)

The Mac runs the launchd agent `dev.spooled.studio-driver` from `/Users/onesc/Code/Projects/spooled/apps/studio-driver`, a clone on `main`. From ceres:

```sh
ssh minerva 'cd /Users/onesc/Code/Projects/spooled && git status --short && git pull --ff-only origin main && git log --oneline -1'
ssh minerva 'cd /Users/onesc/Code/Projects/spooled && export PATH=$HOME/.bun/bin:/opt/homebrew/bin:$PATH && pnpm install --frozen-lockfile'   # only if pnpm-lock.yaml changed
ssh minerva 'launchctl kickstart -k gui/$(id -u)/dev.spooled.studio-driver'
```

Stop if `git status --short` prints anything: the Mac's checkout has local changes; report them. `bin/ocr` needs no rebuild unless `ocr/ocr.swift` changed (`pnpm build:ocr`).

Check it came back up:

```sh
ssh minerva 'launchctl print gui/$(id -u)/dev.spooled.studio-driver | grep -E "^\s+(state|pid) ="'          # state = running, a new pid
ssh minerva 'tail -n 30 ~/Library/Logs/spooled-studio-driver.log'                                          # no crash since the restart
ssh minerva 'cd /Users/onesc/Code/Projects/spooled/apps/studio-driver && set -a && . ./.env && curl -s -H "Authorization: Bearer $STUDIO_DRIVER_TOKEN" localhost:${STUDIO_DRIVER_PORT:-4630}/health'
```

`/health` must answer with `failure: null` and `controls.slots: "found"`. It only reads Studio (it may click the Device tab, as it does on every check spooled already makes). Do not POST any command. The first real slot-set runs with the owner watching, as the README says.

## 8. Stop condition

If this spec is wrong or ambiguous, or the fixtures disagree with it, stop and report; do not guess.
