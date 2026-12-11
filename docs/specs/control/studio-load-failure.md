# Studio driver: a file Studio cannot load, and the Filament field read as one line

**Status.** implemented on branch `fix/studio-load-failure-dialogs`, written 2026-12-11 after err-3 and err-8 on ceres · **Owns.** print-prepare's handling of Studio's load failure dialogs, the Linux main window pick, the helper's reveal, and slot-set's Filament field · **Size.** small.

## What happened, measured on ceres on 2026-12-11

1. **err-3, 16:33 JST.** print-prepare opened `synth-stand-set-pla-black`'s file. The Bambu Studio CLI had written `value=""Bambu Lab X2D 0.4 nozzle""` into `Metadata/model_settings.config`. That is not valid XML, so Studio showed two modal dialogs: "Bambu Studio error" ("Loading of a model file failed.", OK) and "Warning" ("The file does not contain any geometry data.", Yes). The driver failed with `DriverCrashed: reveal failed: xdotool timed out`.
2. The helper's `reveal` runs `xdotool mousemove --window W --sync 10 10`. When the pointer is already on that point, `--sync` waits for a move that never happens, and the 10 s timeout fires. Both dialogs sit at (1, 22) on `:77`. A second reveal of the same window, or a reveal of the other dialog, puts the pointer where it already is. The helper's own `click` op already avoids `--sync` for this reason.
3. After the failed load, Studio cleared its main window's title (`WM_NAME` is empty). `pickMainWindow` takes only titled windows, so it took the modal "Warning" dialog as Studio's main window. From then on, the self-check read "Device tab cannot be found", and print-prepare at 16:41:55 failed with "Studio's Home tab cannot be found". The dialog has `WM_TRANSIENT_FOR` set to the main window and `_NET_WM_WINDOW_TYPE_DIALOG`.
4. **err-8, 16:32 JST.** slot-set opened Materials Setting for ams1-4. OCR read the field label and its value as one line, "Filament Generic PLA". `openBrand` wants a line that is exactly "Filament", so it failed with "shows no Filament field".

## Acceptance criteria

1. The Linux helper reports `dialog: true` for a window with `WM_TRANSIENT_FOR` or the dialog window type. `pickMainWindow` never takes such a window. When no candidate has a title, it takes the largest on-screen untitled candidate. The Mac lists no `dialog` field and keeps its behaviour.
2. `reveal` never waits for a pointer move. When the pointer is already on the point, it goes to a near point.
3. "Bambu Studio error" with "Loading of a model file failed" and "Warning" with "does not contain any geometry data" are harmless dialogs: before a command, the driver closes them. They report a load that already failed.
4. When one of them comes up during print-prepare's load, the driver closes it, then closes the other one if it follows, and fails with `BadRequest` "Studio could not load the print file". The fix tells the caller to slice the file again and store it again. It does not crash and it does not leave a dialog open.
5. slot-set finds the Filament field when OCR joins the label and the value. The driver clicks the value part of that line.

## Files

- `apps/studio-driver/linux/helper/studio_desktop.py`: `reveal`, and `dialog` in the `windows` op.
- `apps/studio-driver/src/domain/models/studio-window.ts`: `dialog` field, `pickMainWindow`.
- `apps/studio-driver/src/domain/services/harmless-dialogs.ts`: two entries, `isLoadFailure`.
- `apps/studio-driver/src/application/use-case/print-job.ts`: `answerOpenDialog`.
- `apps/studio-driver/src/application/use-case/slot-set.ts`: `filamentField`.
- Tests beside each file.

## Non-goals

- Making the CLI write valid XML. The file recipe in `~/src/spooled-files/README.md` escapes the quotes after slicing.
- Checking a file before upload. spooled's API stores what it is given.
- Starting a print.

## Test plan

Unit tests: `pickMainWindow` with an untitled main and a titled dialog; `isHarmless` for both texts; `answerOpenDialog` with each load failure dialog in the fake Studio fails with `BadRequest` and closes the dialog; `filamentField` on a joined line and on two lines. Python: `reveal` with the pointer already on the target does not call `--sync`. Run `pnpm test`, `pnpm typecheck` and `pnpm lint` in `apps/studio-driver`, and the helper's `unittest`.

Live, after onesc or moss restarts the driver on this branch: `/health` reads Studio again, the leftover "Warning" closes at the next command, and a slot-set on ams1-4 reaches Select Filament. No print is started for this test.

## Stop condition

Stop when the criteria pass in tests and the branch is pushed. If a live check shows a third load failure dialog, add it to the list from its evidence. Do not click it by hand.
