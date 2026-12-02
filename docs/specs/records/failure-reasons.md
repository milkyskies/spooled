# Read the reason a print failed

The printer knows why a print stopped. It reports error codes, called HMS, and a current fault number. The numbers mean nothing to the owner. "0300-4000-0002-0001" becomes "the nozzle clogged" only after a table says so.

With this feature, a failed print gets a readable reason, such as "the print came loose from the plate", shown on the print and usable in totals. The owner sees the reason without opening the printer's screen. When no code matches, the reason stays empty. An empty reason is honest, and a guessed one is not.

Today the reason of every print that the printer recorded is empty. spooled reads the printer's error number and failure text but keeps neither. Cancel codes already mark a print as cancelled instead of failed. Old prints carry free-text reasons that the owner typed.

**Status.** the second layer is built, the first is not · **Built.** the printer's own sentence and code as the failure reason · **Not built.** the fixed list of reason classes and the pick list · **Owns.** the list of reasons, and how a printer code becomes one · **Needs.** the printer connection · **Size.** medium

## Decision

Proposal: two layers.

1. **A short reason class** from a fixed list: stuck to the plate failed, spaghetti or detached, layer shift, clogged nozzle, filament ran out, warping, stringing, under-extrusion, power failure, cancelled by the owner, no status update, emergency stop, other. The list is Bambuddy's. It makes a total possible ("six failures from adhesion").
2. **The printer's own sentence and its code**, as the printer's screen shows them, kept as detail.

How the class is chosen:

- Read the error codes the printer reports during the print, not only at the end, because the printer clears a fault when it is resolved.
- Keep the latest faults seen during this run. Faults that were already showing before the print began are ignored: they are stored in the running record at the start ([save a print when it starts](save-print-at-start.md)).
- Match by the whole code, never by the module part. Bambuddy mislabelled a cancel on the H2D because its echo code shared a module with a real fault.
- Ignore faults that only echo something the owner did, such as a pause or a cancel. Those become "cancelled by the owner".
- When nothing matches, the class is empty and the printer's sentence is still kept.
- A fault during a successful print is kept as detail and never becomes a reason.

The text catalogue is built from the files of the owner's own Bambu Studio, as Bambuddy built its catalogue. Bambuddy's catalogue is not copied. Its licence for some texts is unchecked, so the build must check the licence of Studio's files first.

## Built so far

A print that ends failed gets the sentence and code of every fault the printer listed during the run, newest first, such as "AI detected potential print shift or collapse. (0500-8000-0002-0099)". A print that ends on a cancel code gets "Cancelled by the owner". A failure with no fault, a finished print and a print whose end was not seen get no reason. The sentences come from Bambu's table ([printer errors](../control/printer-errors.md)), and a code without one shows as "Printer code 0700-8001". Faults already listed when the run appeared are ignored. A fault stays in the list when the printer drops it at the end. The list is kept in memory, so a restart during the print forgets what came before it. The reason is written once as the job is stored, so an owner's later edit is never overwritten. The text catalogue is not built from Studio's files: it is fetched from Bambu at run time.

## Behaviour

1. A print fails halfway. The printer reports a fault and the print stops.
2. spooled matches the full code and finds "filament ran out".
3. The print shows "Failed: filament ran out" and the printer's own sentence under it, with the code.
4. The owner can change the reason ([correct a print after it is recorded](editable-print-results.md)).
5. A failed print with no match shows "Failed" and the printer's sentence. A pick list lets the owner choose a class.

## Edge cases

| Situation | What happens |
|---|---|
| Two faults in one print | The last fault that was not an echo of the owner's action becomes the reason. The first stays in the detail |
| The fault clears before the print ends | The fault seen during the run still counts, because the run stored it |
| A fault from before the print is still listed | Ignored. Bambuddy found old faults lingering in the printer's list |
| spooled was down when the fault appeared | No fault was seen. The reason stays empty. The printer's final failure text, if any, is kept |
| The code is unknown to the catalogue | The class is empty. The code is shown as the printer sent it, so it can be added later |
| The same code means different things on two printer models | The catalogue is keyed by model. Which key the X2D uses is not checked |
| The owner stops the print on the printer's screen | The cancel codes mark it cancelled. No reason class beyond "cancelled by the owner" |
| The owner stops it from the app | Same. [Pause, resume and stop](../control/pause-resume-stop.md) says so before it sends the stop |
| The printer loses power | No fault arrives. After the outage the print is closed as "end not seen" and flagged ([save a print when it starts](save-print-at-start.md)). The class is empty |
| The camera detects spaghetti and the printer pauses | The printer reports a fault code, and the class is "spaghetti". [Failure spotting](../eyes/failure-spotting.md) owns the detection itself |
| The owner already typed a reason | The typed reason wins and is never overwritten by a code |
| A repeated report | The same fault is stored once |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The catalogue is missing or cannot be read | Nothing. The codes are shown raw | Everything else |
| A fault arrives in a form spooled cannot read | Nothing. It is logged | The print, with no reason |
| The save of the fault list fails | Nothing. It is tried at the next report | The faults held in memory |

## Alternatives

- **Free text only.** What exists today. No totals, and the owner types every reason.
- **Map by module.** Short, and wrong: Bambuddy's fix.
- **Guess from progress and material.** A guess reads like a fact. Rejected.
- **Use Bambuddy's catalogue file.** Fast. Its licence is unchecked, and it has English only.

## Consequences

- Totals by reason become possible ([print statistics](print-statistics.md)).
- The catalogue needs a rebuild when Studio updates.
- English only. A Japanese text can come from Studio's own files later.

## Not in this feature

- Showing a live fault while the print runs: [printer errors](../control/printer-errors.md).
- Alerting the owner: [phone alerts](../eyes/phone-alerts.md).
- Asking the owner for the verdict: [the outcome question](outcome-question.md).

## How we know it works

- Feed a recorded fault stream with one real fault: the right class, the printer's sentence and the code.
- Feed only an echo of a cancel: "cancelled by the owner", no fault class.
- Start a print with an old fault showing: the reason stays empty.
- On the real X2D: record one real failure and check the code against Studio's text. Not done.

## Open

- Which serial prefix the X2D uses in the catalogue. Not checked.
- The licence of Studio's text files. Not checked.
- Is the class list right for this shop? The owner decides.

## Sources

- Bambuddy: backend/app/services/hms_errors.py, backend/app/data/hms_catalog.json, backend/app/main.py (the failure-reason map and its derive step), backend/app/services/bambu_mqtt.py (the parsing of HMS and current fault), CHANGELOG.md (the entries on the H2D cancel echo and on lingering faults)
- spooled: apps/api/src/infrastructure/printer/report.ts, apps/api/src/domain/models/printer-report.ts, apps/api/src/domain/models/print-job.ts, apps/api/src/application/use-case/follow-printer.ts
