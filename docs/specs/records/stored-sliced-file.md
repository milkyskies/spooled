# Keep the sliced file of each print

A sliced file is the exact recipe of a print: the layers, the filament, the settings. When a print finishes, Studio keeps its copy in the printer's internal memory, which nothing outside can read. If a hook sells well, the owner wants to print the same file again without slicing it again.

With this feature, spooled keeps a copy of the sliced file, links it to each print, and recognises the same slice when it arrives twice. A reprint sends the stored file, and the same layers are used for [grams by layer](grams-by-layer.md).

Today spooled reads the sliced 3MF from the printer over FTPS to get grams, and keeps only the numbers. Port 990 answered with TLS on our X2D, and the status report showed no storage card. Whether it serves the printer's cache folder without a stick is not checked. The tools on the Mac save each plate's file in the design's prints folder, which is generated and not committed.

**Status.** the copy from the Mac or the owner, the copy of a print started outside spooled, and Print again are built. The copy from the USB stick is not. See [As built](#as-built) · **Owns.** where sliced files are kept and how two files are told apart · **Needs.** the printer connection, a USB stick for part of it · **Size.** large

## As built

- Source 3 only. The owner or the plate tool uploads the file with `PUT /api/plates/:id/sliced-file`, and nothing connects to the printer.
- One copy is kept for each fingerprint, and each print links to the latest file its plate had when the print started.
- Each upload is filed under a [plate version](design-versions.md#as-built). spooled reads the model from the file, as the fingerprint of the meshes on its build plate, so no client names it. The upload may name the fab `commit` and its subject as `note`. A new model begins the next version, and the same model with other settings, or with a part moved on the plate, adds a file to the same version. The answer adds `version`, `newVersion` and `settingsOnly`. A file with no readable model is refused.
- Every file of a plate belongs to a version. A file without one is kept only for a print started outside spooled, see below.
- A start sends the newest file of the version the run prints: the newest version, or the older one the owner pinned. The fingerprint of that file is the run's identity, shown short on hover beside "v3".
- A print of a run pinned to an older version is linked to that version's newest file at its start, the file the start sent, instead of the plate's newest. [Events, actions and kept sliced files](../../data-model-phase-2.md#w-events-actions-and-kept-sliced-files) owns the tables and routes.
- The file is kept in Postgres, up to 50 MB, and downloads through `GET /api/sliced-files/:id`.
- The link goes by the plate name and design as the print started. The file is not checked against the print's layer count or plate name.
- Start in spooled is the only start that sends a file. A print started in Studio or on the printer is recorded as before, and its file is saved from the printer's cloud link while it runs. A saved file whose model is on a version joins that version as a slice, and the print joins the version. A saved file whose model is on no version stays with the print alone and begins nothing.
- The print page and the Printer tab say "Started outside spooled" for such a print, with "from a plate version", "not from a plate", or "no file kept" when the file could not be saved.
- A reprint is Print again on a version row of the design page, or `AddQueueEntry` with `versionId`. It queues a run pinned to the version, and the owner starts it. The start sends the version's newest file with every check of [start print](../control/start-print.md). A version with no file cannot be printed again.
- Not built: the copy from the USB stick, and a rule for how many files are kept.
- The assistants can list a plate's files and cannot download one.

## Decision

Proposal: keep one stored copy for each distinct slice, and link every print that used it.

Where a copy can come from, best first:

1. **The file spooled itself sends** through [start print](../control/start-print.md). This is exact by construction. Start print needs a USB stick in the printer.
2. **The USB stick, for a file sent there on purpose.** In Studio that means Send with External picked, and then starting the print. The stick then holds the exact file, and port 990 serves external storage. There is no stick in the printer yet. None of this has been tried on our X2D.
3. **The Mac, at slicing time.** The plate tool already holds the file. This is the file "as sliced". It may differ from what the printer got, because a print started from the Studio window slices again (unverified).

**Studio's Print button never uses the stick.** By Bambuddy's own warning text, that button sends to internal memory on the H2 series, P2S and X2D, even with a stick in and "Store sent files on external storage" switched on. Not tested on our X2D. So a stick changes nothing for a print started with that button.

The printer's internal memory is not readable. When the printer reports a path that means internal memory, spooled stores nothing from the printer and says so.

Two files are the same slice when the fingerprint of their layers matches: the sum of the plate's G-code parts with their names and sizes, as Bambuddy computes it. A new wrapper around the same slice still matches. The copy with the most information wins, and a copy is only linked to a print after a check of the plate name and the layer count.

A reprint sends the stored file with the checks of [start print](../control/start-print.md), which owns every safety rule. This feature adds none and starts nothing by itself.

Rules:

- spooled never deletes files from the printer. Bambuddy deletes them after a print, and spooled must not.
- Files are downloaded after the print ends, one transfer at a time. Two heavy transfers made Studio lose its connection in Bambuddy (a reported case).
- A stored file is served only with the owner's key, never by a public link.
- The first step is a read-only listing of port 990 and its cache folder, to see what the X2D shows without a stick.

## Behaviour

1. The owner slices a hook plate. The Mac tool stores the file, and spooled links it to the plate.
2. The print runs. At its end spooled links the print to the stored file.
3. The print page shows "file stored, 412 KB, sliced 2 December".
4. A month later the owner opens the plate's version and taps Print again. The run joins the queue pinned to that version, and [start print](../control/start-print.md) takes over when the owner presses Start.
5. Slicing the same plate again with no change gives the same fingerprint. spooled shows "same slice, already stored" and keeps one copy.

## Edge cases

| Situation | What happens |
|---|---|
| The same slice arrives twice, in a new wrapper | One copy. The second source adds only its link |
| The slice changed in a small way | A different fingerprint, a new copy, and the old one stays |
| The file Studio sent differs from the Mac's copy | If the file was sent to the stick on purpose, the stick's copy wins. If not, the print is linked to the Mac's copy with "as sliced, not checked" |
| The layer count of the stored file differs from the print | Not linked. The print says "file not matched" |
| The print was sent to internal memory, as Studio's Print button does with or without a stick | Nothing is read from the printer. The Mac's copy is offered if the plate name matches |
| There is no stick | Only the Mac's copy is available |
| The stick is full or removed during the print | Nothing is done to it. Studio and the printer deal with it |
| The printer is busy | The download waits until the print ends, and waits for any other transfer |
| The connection drops during a download | Dropped and tried again at the next end of a print. A half file is never kept |
| Two prints end close together | Downloads run one after the other |
| A version has no stored file | Print again is disabled with "No file kept for v1. Slice the plate again to print it." |
| The disk is nearly full | New files are not stored, and the owner is told. Nothing is deleted without the owner's choice |
| A reprint asked from two phones | [Start print](../control/start-print.md) owns it. One plate on the bed is checked there |
| An assistant asks for a file | It can read the list of files and their links, not download the file itself |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The download fails | "File not stored", with the reason | The print, without a file |
| The fingerprint cannot be computed | The file is stored by name and size, flagged | The file |
| The stored file is damaged | The reprint is refused | The record, for the owner to remove |

## Alternatives

- **Do not store files.** Smaller, but every reprint needs a new slice, and the exact recipe of a past print is lost.
- **Store only the Mac's copy.** Easy, and may differ from what ran.
- **Download from the printer after every print.** Costs bandwidth and may disturb Studio. Only after the print ends, one at a time.
- **Compare whole files instead of the fingerprint.** A new wrapper would look different.

## Consequences

- Reprints and checks of old prints become possible.
- Storage grows by about half a megabyte for each distinct slice.
- A stick gives exact files only for prints spooled starts and for files sent to the stick on purpose. A print from Studio's Print button stays "as sliced".

## Not in this feature

- Sending the file and starting a print: [start print](../control/start-print.md).
- A view of the layers: [G-code preview](../upkeep/gcode-preview.md).
- Slicing from a phone: [phone slicing](../upkeep/phone-slicing.md).

## How we know it works

- The same plate saved twice stores one copy.
- A file with a new wrapper matches the old one.
- A print is linked only when the name and layer count match.
- A download is not started while another transfer runs.
- On the real X2D: list port 990 with no stick, then with one. With the stick in, print once with Studio's Print button and once through Send with External, and see which file appears. Not done.

## Open

- Does port 990 serve the cache folder on our X2D without a stick? Not checked.
- Is a storage limit needed, and how large? The owner decides.
- Is a stick wanted? Only the owner can say.

## Sources

- Bambuddy: backend/app/services/archive_gcode_hash.py, backend/app/services/print_storage.py, backend/app/main.py (the claim of a re-sent archive), CHANGELOG.md (the entries on the file transfer, the internal path and the lost Studio connection)
- spooled: apps/api/src/infrastructure/printer/bambu-files.ts, apps/api/src/infrastructure/printer/print-file-paths.ts, apps/api/src/infrastructure/printer/slice-info.ts, apps/api/src/application/use-case/report-of-print.ts
- fab: docs/making/plates.md, docs/making/printer.md (USB port), docs/making/research/2026-12-01-bambuddy-port-list.md
