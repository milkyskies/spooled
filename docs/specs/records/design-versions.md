# Versions of a plate

A design is printed, tried, measured and changed, often several times. Each try has a model, a print and a result. The next change is only as good as what is known about the last try.

With this feature, each plate keeps a list of its versions. The hook coupon's version 1 would read: the commit it came from, hooks 1.5 mm deep, printed in 57 minutes in black ELEGOO PETG, verdict failed because the hooks do not lock, three caliper measurements beside their designed sizes, and the sliced file. An assistant that is asked for version 2 reads the list first.

Today spooled keeps each plate's newest slice and each print, and nothing joins a print to the model it came from. A new slice replaces the old one. The hook coupon's version 1 is written by hand in a notes file in the design's folder, and its sliced file is overwritten by the next slice.

**Status.** built except the file copy, the settings-only choice and the history of moved prints, untried with the plate tool on the Mac · **Owns.** a plate's versions: when one begins, its verdict, its measurements, and which prints belong to it · **Needs.** nothing. The file copy needs the first step of [stored sliced file](stored-sliced-file.md) · **Size.** large

## Decision

Agreed with the owner on 2026-12-01:

- A version belongs to one plate, not to a whole design.
- Versions live in spooled.
- All designs stay in one repository.
- The verdict of a version is separate from the result of a print. A print can succeed and its version can still fail, as the first hook coupon did.
- The reasoning behind a design stays in its README, and a lesson that helps other designs stays in fab's print results page.
- The plate tool on the Mac creates the version when it slices and keeps a copy of the sliced file.
- The design steps tell an assistant to read a plate's versions before changing the plate.
- The notes file of the banto mount stays until this works. Its entry then moves here and the file goes.

Proposal for the rest:

- **A version begins** when a plate is sliced and its newest version has already been printed. Slicing again before any print replaces the unprinted version's slice, so ten tries in the slicer leave one version.
- **A slice with no change** to the parts or the settings begins no version. A reprint belongs to the same version.
- **A version holds** its number, the commit, whether files were changed but not committed, what changed in one or two sentences, its slice, its verdict with a reason, its measurements, and its prints.
- **What changed** is written by the assistant that made the change.
- **The verdict** is untested, works, works with changes, or failed. The owner gives the verdict. An assistant may write down a verdict that the owner said.
- **A measurement** is a name, the size designed, the size measured, and a note such as "unreliable, the walls moved". The difference is worked out when shown.
- **Photos and files** are not stored twice. Photos belong to the version's prints as in [print photos](print-photos.md), and the file belongs to [stored sliced file](stored-sliced-file.md).

## Behaviour

1. An assistant changes the hook and slices the plate. The plate page shows "Version 2, not printed".
2. The owner prints it. When the print is recorded, it joins version 2.
3. The owner tells Claude "it locks now, 92.9 between the hooks". Claude writes the verdict and the measurement.
4. The plate page lists the versions, newest first, each with its verdict, what changed and its prints.
5. Before version 3, the assistant reads the list, including what failed.

## Edge cases

| Situation | What happens |
|---|---|
| Files are changed but not committed when the plate is sliced | The version keeps the last commit and says that uncommitted changes were in it |
| The plate is sliced three times before printing | One version, with the newest slice |
| Only the filament or a setting changed | A new version once the last one was printed, and the change names the setting |
| The same version is printed twice with different results | Both prints join the version. The verdict stays one |
| Studio slices the plate again before sending | The print joins the newest version of the plate, marked as sliced again in Studio |
| A print began before the newest version was made | The print joins the version that was newest at its start |
| A print of an unknown plate | It joins no version, and the owner can pick one |
| A print joined the wrong version | The owner or an assistant moves the print. The move is kept in the history |
| One plate holds parts of two designs | The version belongs to the plate, and both designs show the plate |
| spooled does not answer when the plate is sliced | The slice is saved on the Mac, and the version is made when the slice is sent later |
| A plate is renamed | Its versions stay with it |
| A plate is deleted | Refused while the plate has versions with prints |
| Two assistants slice the same plate at once | The second slice replaces the first, because neither was printed. Each is told the version number it got |
| Prints older than this feature | They join no version. The hook coupon's version 1 is entered by hand |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The version cannot be saved | The plate tool says "version not saved" and how to send it later | The slice on the Mac |
| The file copy fails | "File not kept" on the version | The version, without its file |
| A verdict is given for a version with no print | Accepted, with a notice that nothing was printed | The verdict |

## Alternatives

- **Versions in Markdown.** Agents read files easily, but a file does not join a print, a photo or a sliced file, and each design would grow its own format. spooled answers an agent's question just as well.
- **One version for the whole design.** A change to the hook coupon would give the holder a new version that nobody printed.
- **Git tags or a repository for each design.** A commit has no verdict and no print, and the shared joints would be copied into every repository.
- **A version for every slice.** Most slices are never printed, and the list would fill with them.

## Consequences

- A failed try stays findable, with numbers.
- A good version can be printed again from its own file.
- The assistant that changes a plate has to write what changed.
- Two records must not drift: lessons stay in fab, and the version holds only what happened to that version.

## Not in this feature

- Photos of a print: [print photos](print-photos.md).
- Keeping files read from the printer: [stored sliced file](stored-sliced-file.md).
- Correcting a print's grams or result: [correct a print](editable-print-results.md).
- Building a model from an old commit.

## How we know it works

- Slice twice without printing: one version.
- Slice, print, change, slice: two versions, and the print is on the first.
- Slice with no change after a print: no new version.
- A print that succeeded shows on a version marked failed.
- The hook coupon's version 1 shows its three measurements and its print.
- A fresh assistant, asked what was wrong with the hooks, answers from spooled alone.

## Open

- Is a settings-only change a version, as proposed, or a note on the same version? The owner decides.
- May an assistant set a verdict on its own, from a photo or a measurement? The proposal says no. The owner decides.
- Should the sold product name the version it is printed from? The owner decides.
- How long are the files of failed versions kept? The owner decides.

## Sources

- Bambuddy: none
- spooled: apps/api/src/infrastructure/db/schema.ts, apps/api/src/application/use-case/update-print-job.ts
- fab: tools/print/plate.py, docs/making/plates.md, projects/banto-mount/NOTES.md
