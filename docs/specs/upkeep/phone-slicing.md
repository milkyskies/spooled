# Slicing a plate from the phone

Slicing turns a design's exported parts into a plate the printer can run. Today it happens on the owner's Mac. A script in the fab repository reads the design's plate list, asks spooled for each filament's slicer preset and limits, runs Bambu Studio's command line, checks the finished file against the limits, writes the plate to the Mac and sends spooled its time, grams and temperatures. The owner needs the Mac for all of it.

With this feature, the owner taps "Slice" on a plate in spooled, from the phone, and the server slices it. Example: at work, the owner sees that the white PETG ran out and the grey spool is loaded instead. They change the plate's filament in spooled, tap Slice, and by the evening the plate is ready with the right temperatures and grams.

Bambuddy does this with a second program beside it. A "slicer sidecar" is a container that wraps Bambu Studio's or Orca Slicer's command line behind a small web service. Bambuddy sends it a model, three setting files and gets back a sliced file with the time and grams in the answer's headers. Slicing is a background job that the page polls, with progress. Bambuddy's image is built for one kind of computer, amd64. The sidecar has no login, so Bambuddy added a setting to publish it on one address only.

Today the server slices nothing and has neither Bambu Studio nor the design files. The printer notes in the fab repository list the traps the script already handles: the command line does not follow a preset's inheritance, it puts the purge tower where the right nozzle cannot reach, and it reads meshes and 3MF files, not STEP.

**Status.** proposed, not built, and the proposal is to wait · **Owns.** where slicing runs and what a request from the phone does · **Needs.** the exported parts on the server, Bambu Studio's command line on the server, and [stored sliced file](../records/stored-sliced-file.md). A slice that cannot reach the printer is only useful with [start print](../control/start-print.md) · **Size.** large

## Decision

Proposal: do not build this yet. Build it when two things exist, and then run the same script, not Bambuddy's sidecar.

1. **The parts must be on the server.** The exported STEP files and the plate list live in the fab repository on the Mac. The repository has no remote, so the server cannot fetch them. Something has to copy them over after each export. That is the real work in this feature. The owner designs on the Mac, with FluidCAD, so a re-slice from the phone only makes sense for a change of filament, nozzle or plate, never for a new shape.
2. **A finished plate must be able to reach the printer without the Mac.** Studio re-slices a plate when the owner prints from its window. Without [start print](../control/start-print.md), a plate sliced on the server has to go back to the Mac to be printed. The feature would save a step only after sending exists.

When both exist, run the existing script on the server. It already holds the hard-won rules: presets merged along their inheritance, the purge tower's position, the filament limits that stop a bad file, the nozzle and build plate checks and the reading of temperatures from the finished G-code. A sidecar would need those rules again beside it. The owner already decided that Bambu Studio stays the slicer, so the server needs Studio's command line, not Orca's.

## Behaviour if built

1. The plate's page shows "Slice again" when the plate's slice is out of date, or on request.
2. The owner taps it. A confirmation shows what will be used: the plate's filaments, the nozzle and the build plate, as fitted now. Slicing touches nothing on the printer, so no further question is needed.
3. spooled starts a job and shows "Slicing", with the stage when the slicer reports one. A job of a few seconds to a minute is typical for Bambuddy. Our plates, with several filaments and a purge tower, have not been timed on a server.
4. The job ends. spooled shows the new time, grams and temperatures and "Slice is current". The old file stays until the new one is complete.
5. If the plate is out of limits, the page says which limit and by how much, and no file is replaced.

## Edge cases

| Situation | What happens |
|---|---|
| The owner taps twice, or two phones tap together | One job. The second tap joins it |
| An assistant asks for a slice at the same moment | The same job. Nobody gets a second slice of the same plate |
| The server restarts during a slice | The job is lost. The page says "Slicing was interrupted by a restart" and offers it again. The last good file is untouched |
| The slice takes too long | Bambuddy gives up after a limit and says "the slicer did not answer in time", separate from "the slicer cannot be reached". The limit for spooled is open |
| The slicer produces a tiny or broken file | The file is checked before it replaces anything. Bambuddy once queued 28-byte files that did nothing and could even be sent to the printer. The check reads the file back, finds the G-code and the plate, and compares nozzles and temperatures with the limits, as the script does now. Bambuddy found two more traps. A file sliced without the printer's start G-code still heats and moves but extrudes nothing. A preset the slicer cannot resolve slices with its built-in defaults, so a PETG plate came out at PLA temperatures |
| A filament has no limits in spooled | The slice is refused with the filament's name. That is the script's rule today |
| A filament has no passed test on the fitted nozzle and build plate | The slice goes ahead and names the filament, as the script does |
| The plate needs a spool that is not loaded | The slice goes ahead and the plate stays "Not ready" through the readiness checks. Slicing is not printing |
| A plate is printing while a new slice replaces its file | The running print continues from the printer's own copy. The stored file changes, and the page marks the print as made from an earlier slice. The printer is never touched |
| The part files changed since the last export | The slice uses the files on the server and says which export they came from, with its date |
| The part files are not on the server | "The parts of this plate are not on the server". No slice |
| The server is slow or low on memory | One slice at a time. A queue of one |
| The owner is on a phone away from home | Slicing works only if spooled can be reached. See [phone app](phone-app.md) |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Bambu Studio's command line is missing or fails | "The slicer on the server failed", with the line the slicer printed | The old file and the job's log |
| The preset cannot be found | "Preset not found for the nozzle size", with its name | The old file |
| A limit is broken | The limit and the amount | The old file |
| spooled cannot save the result | "Sliced, but not saved" and a retry | The file in a temporary place for an hour |
| The server's storage is full | "No room for the slice" | The old file |

## Alternatives

- **Keep slicing on the Mac.** It works today and it is the only way that needs no new work. The cost is that the Mac must be on and nearby.
- **Bambuddy's sidecar.** A ready container with progress and job handling, with no login of its own, built for one computer type, and it duplicates the script's rules.
- **Remote desktop to the Mac from the phone.** Works with no new code and is awkward on a phone.

## Consequences

- The owner could change a spool and re-slice without the Mac.
- The server needs Studio's command line, and its version is a thing to keep. Bambuddy's changelog shows sidecars breaking on a new Studio release: folders no one but root could open, and a new bundled format for presets.
- Every change to the script now runs in two places unless the Mac stops slicing.

## Not in this feature

- Storing the file: [stored sliced file](../records/stored-sliced-file.md).
- Sending a plate to the printer: [start print](../control/start-print.md).
- Looking at the result: [preview of a sliced plate](gcode-preview.md).
- Designing or changing a shape: stays in the design skill on the Mac.

## How we know it works

- A plate sliced on the server and a plate sliced on the Mac from the same files give the same time and grams.
- A refused filament, a missing preset and a broken file each leave the old file untouched.
- Two taps give one job, and a restart gives an honest message.
- On the real X2D: print a plate sliced on the server and compare it with one sliced on the Mac.

## Open

- Does the owner want to slice away from the Mac enough to copy the parts over? The owner decides.
- What kind of computer is the home server, and can Bambu Studio's command line run on it? Not checked.
- Does the command line on a server need a display? Bambuddy's notes say its picture export does, and its slice does not. Not checked for ours.
- How long does one of our plates take to slice on the server?

## Sources

- Bambuddy: backend/app/services/slicer_api.py, slice_dispatch.py, slice_output_check.py, plate_thumbnail.py, CHANGELOG entries for #2671, #2730, #3524, and the one on publishing the sidecars on one address
- spooled: apps/api/src/domain/models/plate-slice.ts, apps/api/src/application/use-case/update-plate.ts, docs/data-model.md
- fab repository: tools/print/plate.py, docs/making/plates.md, docs/making/printer.md
