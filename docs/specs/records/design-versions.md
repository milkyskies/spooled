# Versions of a plate

A design is printed, tried, measured and changed, often several times. Each try has a model, a print and a result. The next change is only as good as what is known about the last try.

With this feature, each plate keeps a list of its versions. The hook coupon's version 1 would read: the commit it came from, hooks 1.5 mm deep, printed in 57 minutes in black ELEGOO PETG, verdict failed because the hooks do not lock, three caliper measurements beside their designed sizes, and the sliced file. An assistant that is asked for version 2 reads the list first.

Today spooled keeps each plate's newest slice and each print, and nothing joins a print to the model it came from. A new slice replaces the old one. The hook coupon's version 1 is written by hand in a notes file in the design's folder, and its sliced file is overwritten by the next slice.

**Status.** built except the history of moved prints. Versions come from the slice upload since 5 December 2026, and spooled reads the model from the file itself since 6 December 2026. Print again is built. Untried with the plate tool on the Mac · **Owns.** a plate's versions: when one begins, its verdict, its measurements, and which prints belong to it · **Needs.** nothing. The file copy needs the first step of [stored sliced file](stored-sliced-file.md) · **Size.** large

## As built

Built on 2026-12-05 and changed on 2026-12-06:

- `PUT /api/plates/{plateId}/sliced-file?filename=<name>.3mf&commit=<short sha>&note=<url-encoded commit subject>` is the only way a version begins. `commit` and `note` are optional. No client names the model.
- spooled reads the model from the uploaded 3MF. The model fingerprint hashes the meshes of the objects on the build plate: each object's vertices and triangles, its parts with their place inside it, and the objects sorted so their order does not count. Where a part stands on the plate, its build item transform, is left out. Moving or turning a part on the plate in Studio is a settings change.
- A rotation that fab bakes into the mesh, `rotate` in `plates.toml`, changes the fingerprint and begins a version. The orientation changes the print, so it counts as a model change.
- On 2026-12-06 two slices of the same STEP through fab's pipeline gave byte-identical meshes, and moving a part changed only its build item.
- A fingerprint other than the newest version's begins the next version, with the commit and its subject as the note. The same fingerprint keeps the newest version, and a plate with no version gets version 1. A file with no readable model is refused with `SlicedFileHasNoModel`, and begins nothing.
- A newest version with no fingerprint, such as one entered by hand, takes the first one it is given.
- At every start, before the server takes requests, spooled works out the fingerprint of each kept file that lacks one and gives each version with a file the fingerprint of its newest file. It replaces the STEP hashes the slice script sent before 6 December 2026, and fills the plate `handle-and-blades`, whose version 1 was uploaded by hand. No file is deleted.
- Every plate file belongs to a version: `plate_sliced_file.plate_version_id` is not null.
- The answer adds `version`, `newVersion` and `settingsOnly` to what it returned before. `settingsOnly` is true when the file joined a version that already had another slice.
- The tool `BeginPlateVersion` is gone. `ListPlateVersions` returns each version's model hash and its slices, newest first.
- Every queued run carries the version it will print. It follows the newest version unless the owner pins an older one in the menu of the queue row or card (`pinnedVersionId` on `UpdateQueueEntry`). A start sends the newest file of that version.
- The queue row, the queue card and Next up read "v3 · sliced 4 Dec 14:02", or "v2 · v3 exists" in amber for a run pinned to an older version. Hover shows the first eight characters of the file's hash.
- A run that follows the newest version and whose last slice report names a STEP file reads "Model changed: slice again first", and Start is disabled with the same words. The server refuses the start too. A changed setting alone does not block. A run pinned to an older version prints that version's own file, so a model change does not block it.
- Start on a run pinned to an older version asks "Print v2? v3 exists", and "Yes, print v2" starts it.
- A print of a pinned run joins the pinned version, and its kept file is that version's newest file at the print's start, the file the start sent.
- Each version row on a design's plate list has **Print again**. It opens a small confirm, "Print v2 again?", with the purpose of the plate's newest queued run picked and the other purposes beside it. Add to queue adds a run pinned to that version. The owner then presses Start as usual, and the start sends that version's newest file. A version with no kept file shows the button disabled with "No file kept for v1. Slice the plate again to print it."
- `AddQueueEntry` takes an optional `versionId` with the same meaning, so an assistant uses the same path. A version of another plate is refused with `PlateVersionNotFound`, and a version with no file with `PlateVersionHasNoFile`. Print again is the only way to reprint a stored file.
- A print started outside spooled, whose file spooled saved from the printer's cloud link, joins the version whose fingerprint the file holds, and the file joins that version as a slice. A file whose model is on no version stays with the print alone and begins no version. See [stored sliced file](stored-sliced-file.md#as-built).
- The plate's list on its design shows "v3" with the model fingerprint on hover, the commit and its subject, or "no commit", and each slice: "sliced 4 Dec 14:02" for the first and "settings changed 5 Dec" for each later one. A commit is a link when `VITE_FAB_COMMIT_URL` is set.

## Decision

Agreed with the owner on 2026-12-06, so that every job has one way:

- spooled works out the model from the sliced file. A hand upload and the slice script give the same answer.
- Placement on the plate is a setting. A rotation baked into the mesh by fab is a model change.
- Print again on a version row is the only way to print a stored file again. It queues a pinned run, and the owner starts it as usual.
- A file saved from a print started outside spooled joins a version only when its model matches one. It never begins a version.

Agreed with the owner on 2026-12-05, after "I don't know if the one I'm pressing Start on is the new version or not":

- A version number is what the owner reads ("v3"). The file's hash stays underneath as identity, shown short on hover.
- Only a model change makes a new version. Slicing the same model again with other settings gives a new file and hash under the same version, noted "settings changed 5 Dec". This settles the open question on settings-only changes.
- A version links to the fab commit that made it, with that commit's subject as its one-line note.
- Versions are made by the slice upload, never by hand.
- Every queue row and Next up shows the version a run will print. A run follows the newest version unless the owner pins it to an older one.
- Start on a run whose model changed after its newest slice is disabled. Start on a run pinned to an older version asks first.
- Variations, such as colours and sizes, are not versions.

Agreed with the owner on 2026-12-01:

- A version belongs to one plate, not to a whole design.
- Versions live in spooled.
- All designs stay in one repository.
- The verdict of a version is separate from the result of a print. A print can succeed and its version can still fail, as the first hook coupon did.
- The reasoning behind a design stays in its README, and a lesson that helps other designs stays in fab's print results page.
- The plate tool on the Mac creates the version when it slices and keeps a copy of the sliced file.
- The design steps tell an assistant to read a plate's versions before changing the plate.
- The notes file of the banto mount stays until this works. Its entry then moves here and the file goes.

Proposal for the rest, as amended on 2026-12-05:

- **A version begins** when a slice arrives with a new model hash, printed or not. The proposal of 2026-12-01 replaced an unprinted version instead. The owner's decision of 2026-12-05 replaced that rule.
- **A slice with no change** to the parts or the settings begins no version. A reprint belongs to the same version.
- **A version holds** its number, the commit, whether files were changed but not committed, what changed in one or two sentences, its slice, its verdict with a reason, its measurements, and its prints.
- **What changed** is written by the assistant that made the change.
- **The verdict** is untested, works, works with changes, or failed. The owner gives the verdict. An assistant may write down a verdict that the owner said.
- **A measurement** is a name, the size designed, the size measured, and a note such as "unreliable, the walls moved". The difference is worked out when shown.
- **Photos and files** are not stored twice. Photos belong to the version's prints as in [print photos](print-photos.md), and the file belongs to [stored sliced file](stored-sliced-file.md).

## Behaviour

1. An assistant changes the hook, commits and slices the plate. The upload names a new model hash, so the plate page shows "v2, not printed" with the commit's subject, and every queued run of the plate reads "v2 · sliced 5 Dec 14:02".
2. The owner prints it. When the print is recorded, it joins version 2.
3. The owner tells Claude "it locks now, 92.9 between the hooks". Claude writes the verdict and the measurement.
4. The plate page lists the versions, newest first, each with its verdict, what changed and its prints.
5. Before version 3, the assistant reads the list, including what failed.

## Edge cases

| Situation | What happens |
|---|---|
| Files are changed but not committed when the plate is sliced | The version keeps the last commit and says that uncommitted changes were in it |
| The model is changed and sliced three times before printing | Three versions. Each model is its own version |
| Only the filament or a setting changed | The same version, with a new file noted "settings changed 5 Dec" |
| The model changed and the plate was not sliced again | The run reads "Model changed: slice again first" and Start is disabled |
| A run is pinned to an older version | The row reads "v2 · v3 exists" in amber. Start asks "Print v2? v3 exists" |
| The upload holds no readable model | Refused with `SlicedFileHasNoModel`. Nothing changes |
| A part is moved or turned on the plate in Studio and sliced again | The same version, as a settings change |
| fab lays a part down another way with `rotate` | A new version, because the mesh changed |
| Print again on a version with no kept file | The button is disabled with the reason. `AddQueueEntry` refuses it with `PlateVersionHasNoFile` |
| A print started outside spooled holds the model of a version | Its file joins that version as a slice, and the print joins the version |
| A print started outside spooled holds a model on no version | The file stays with the print, which reads "Started outside spooled, not from a plate" |
| The same version is printed twice with different results | Both prints join the version. The verdict stays one |
| Studio slices the plate again before sending | Start in spooled sends the kept file, so this happens only for a print started in Studio. Its saved file joins the version whose model it holds |
| A print began before the newest version was made | The print joins the version that was newest at its start |
| A print of an unknown plate | It joins no version, and the owner can pick one |
| A print joined the wrong version | The owner or an assistant moves the print. The move is kept in the history |
| One plate holds parts of two designs | The version belongs to the plate, and both designs show the plate |
| spooled does not answer when the plate is sliced | The slice is saved on the Mac, and the version is made when the slice is sent later |
| A plate is renamed | Its versions stay with it |
| A plate is deleted | Refused while the plate has versions with prints |
| Two assistants slice the same plate at once | The uploads take the queue lock in turn. Each is told the version number it got |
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
- A good version can be printed again from its own file, with Print again.
- The assistant that changes a plate has to write what changed.
- Two records must not drift: lessons stay in fab, and the version holds only what happened to that version.

## Not in this feature

- Photos of a print: [print photos](print-photos.md).
- Keeping files read from the printer: [stored sliced file](stored-sliced-file.md).
- Correcting a print's grams or result: [correct a print](editable-print-results.md).
- Building a model from an old commit.

## How we know it works

- Slice the same model twice with other settings: one version, two files, the second a settings change.
- Slice, print, change the model, slice: two versions, and the print is on the first.
- Pin a run to version 1: the queue reads "v1 · v2 exists" and a start sends version 1's file.
- Print again on version 1: a run pinned to version 1 joins the queue, with the plate's last purpose picked.
- Move a part on the plate in Studio and slice again: the same version, as a settings change.
- A print that succeeded shows on a version marked failed.
- The hook coupon's version 1 shows its three measurements and its print.
- A fresh assistant, asked what was wrong with the hooks, answers from spooled alone.

## Open

- May an assistant set a verdict on its own, from a photo or a measurement? The proposal says no. The owner decides.
- Should the sold product name the version it is printed from? The owner decides.
- How long are the files of failed versions kept? The owner decides.

## Sources

- Bambuddy: none
- spooled: apps/api/src/infrastructure/db/schema.ts, apps/api/src/application/use-case/update-print-job.ts, apps/api/src/application/use-case/store-sliced-file.ts, apps/api/src/domain/services/model-fingerprint.ts, apps/api/src/application/use-case/fill-model-hashes.ts, apps/api/src/application/use-case/add-queue-entry.ts, apps/api/src/domain/services/run-version.ts
- fab: tools/print/plate.py, docs/making/plates.md, projects/banto-mount/NOTES.md
