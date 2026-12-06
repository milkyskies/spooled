# print-prepare answers Studio's unsaved project prompt, and any dialog that blocks Open Project

**Status.** design, 2026-12-06. No code is in this commit. · **Owns.** how every driver flow that opens a project in Studio handles a dialog that appears before or during the open, and which unsaved project the driver may discard. · **Implementer.** a sonnet worker, after this spec.

## 1. Goal / intent

On 2026-12-06 14:29 JST print-prepare for "adapter-200mm-flat" failed as NotConfirmed "Studio's Open Project chooser did not open within 10s". Evidence: `~/.local/state/spooled-studio-driver/evidence/2026-12-06T05-29-43.082Z-print-prepare/`. The main window was titled `* adapter-200mm-flat`, a project the driver itself had opened on the earlier attempt that ended in SlotsDiffer (spooled then ran print-cancel, which closes only the Send dialog). On Linux, Studio asks "Bambu Studio - Save" ("The current project has unsaved changes. Would you like to save before continuing?", Yes / No / Cancel, "Remember my choice.") as soon as Open Project is clicked, **before** the chooser opens. `openThroughChooser` polls only for the chooser, so it waited 10 s past a question it never read. `answerLoadDialog` already handles that prompt, but on Linux it is never reached. Why Studio marked the project changed is unknown and this design does not depend on it.

A person then ticked "Remember my choice." and pressed No. `BambuStudio.conf` now holds `"save_project_choise": "no"`, so Studio discards unsaved changes in **any** project without asking. That breaks the README rule that the owner's work is never thrown away. **Decision: revert it** to `""` (Studio asks every time) and let the driver answer the prompt itself.

So: the driver records each project it opens. While it opens a project it watches for every titled dialog, not only the chooser. It answers the unsaved prompt with **No** only when the open project is one it recorded, and with **Cancel** plus a DialogOpen failure otherwise. A failed print-prepare needs no extra close step: the next open discards the driver's own leftover project cleanly. Closing it through File > New Project would raise the same prompt and add painted menu clicks for no gain.

## 2. Acceptance criteria

1. WHEN the driver is about to hand a file to Studio (Linux: before it presses the chooser's Open; Mac: before `--single-instance`), it SHALL write `{ project: projectName(path), path, openedAt }` to `opened-project.json` in its state folder.
2. WHEN any command reads the main window title and the title, with a leading `*` and spaces removed, differs from the recorded `project`, the driver SHALL delete the record.
3. WHEN Studio shows the unsaved prompt (title ends "Save", or text matches `/unsaved changes/`) AND the main title without its `*` equals the recorded `project` by `labelKey` (exact, not prefix) AND the recorded `path` is under `printsPath`, the driver SHALL click **No**, never tick "Remember my choice.", and continue the open.
4. WHEN Studio shows the unsaved prompt and criterion 3 does not hold, the driver SHALL click **Cancel** and fail as DialogOpen, retry `after-fix`, with the prompt's text and `detail.mainTitle`, as today.
5. WHILE `openThroughChooser` waits for the chooser, it SHALL also look for any other on-screen titled window that is not main and not the chooser, every `pollEvery`. WHEN one appears it SHALL answer it through the same classifier as `answerLoadDialog` and then resume waiting for the chooser with a fresh 10 s.
6. WHEN that classifier meets any other dialog during the open, it SHALL press Cancel, Close or No (never Yes, never "Don't show again", never "Remember my choice.") and fail as DialogOpen with the dialog's title and text, not as NotConfirmed after a timeout.
7. IF the chooser still does not open within 10 s with no dialog on screen, THEN the NotConfirmed failure SHALL carry `detail.windows` listing every window as `title#id on|off`.
8. WHEN `/health` or `pnpm self-check` runs, it SHALL read `save_project_choise` from Studio's conf, read-only, and report `unsavedPrompt: remembered` and fail the self-check when the value is not empty.
9. The Mac load path (`answerLoadDialog` after `--single-instance`) SHALL use the same ownership rule as criteria 3 and 4.

## 3. Files likely to change

- `src/domain/services/opened-project.ts` (new): the record service and `isDriverProject`.
- `src/infrastructure/opened-project-file.ts` (new): the JSON file in the state folder.
- `src/infrastructure/config.ts`: `StateConfig.statePath`, default `~/.local/state/spooled-studio-driver` on Linux and `~/Library/Application Support/spooled-studio-driver` on macOS.
- `src/infrastructure/linux-print-files.ts`: dialog watch in the chooser wait (5, 7), record write (1).
- `src/application/use-case/print-job.ts`: export the classifier from `answerLoadDialog`, ownership rule (3, 4, 6, 9).
- `src/application/use-case/check-studio.ts` and `src/domain/models/health.ts`: criterion 8.
- Tests beside each, `src/test-support/fake-studio.ts`, `print-dialogs.ts`, and README "Starting a print" steps 4 and 5.

Do not touch other files without flagging it.

## 4. Non-goals

- No edit to `BambuStudio.conf` by the driver, ever. The driver only reads it.
- No File > New Project or Close Project step after a failure.
- No "Yes" (save) on the prompt. The driver never saves a project.
- No change to spooled's api or to the SlotsDiffer flow.
- **The revert of `save_project_choise` is an operator step, not code.** Do it once, when no print runs and no driver command is in flight: stop `spooled-studio-session.service`, set the key to `""`, start the service. Studio rewrites its conf on exit, so never edit it while Studio runs.

## 5. Test plan

Write the failing tests first.

- `linux-print-files.test.ts`: the prompt appears after the Open Project click; own project then No and the chooser opens (3, 5); foreign title then Cancel and DialogOpen (4); an unknown dialog then Cancel and DialogOpen (6); no dialog and no chooser then `detail.windows` (7).
- `opened-project.test.ts`: record, clear on a different title (2), `* adapter-200mm-flat` matches `adapter-200mm-flat` but `adapter-200mm-flat-v2` does not, a path outside `printsPath` is not owned (3).
- `print-job.test.ts`: the Mac load prompt with and without a record (9).
- `check-studio` test: conf with `"no"` fails, `""` passes (8).

```
cd ~/src/spooled-unsaved-changes-dialog/apps/studio-driver
bunx --bun vitest run
pnpm typecheck && pnpm lint
```

No live test drives Studio while a print runs. A live check after deploy: open a driver project, mark it changed, run print-prepare again, and watch for No.

## 6. Interfaces

```ts
export type OpenedProject = { readonly project: string; readonly path: string; readonly openedAt: string }

export class OpenedProjects extends Context.Service<OpenedProjects, {
  readonly record: (opened: OpenedProject) => Effect.Effect<void>
  readonly current: Effect.Effect<Option.Option<OpenedProject>>
  readonly clear: Effect.Effect<void>
}>()("OpenedProjects") {}

// true only for an exact labelKey match of the title without "*", and a recorded path under printsPath
export const isDriverProject: (mainTitle: string, opened: Option.Option<OpenedProject>, printsPath: string) => boolean

// "discarded": No was clicked and the open goes on. Any other dialog fails as DialogOpen.
export const answerOpenDialog: (pid: number, dialog: StudioWindow, main: StudioWindow) =>
  Effect.Effect<"discarded" | "answered", DriverFailure, OpenedProjects | PrintsConfig | DriverTiming>
```

A missing or unreadable record file reads as `Option.none()`, so the driver discards nothing.

## 7. Stop condition

If the spec is wrong or ambiguous, stop and report; do not guess. In particular, stop if the prompt's No is not where OCR reads it, or if Studio shows the prompt in a place this spec does not name.
