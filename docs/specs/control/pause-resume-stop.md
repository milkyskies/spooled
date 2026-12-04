# Pause, resume and stop

A print sometimes needs a hand while the owner is not at the printer: a spool is tangled, a part has come loose, or the owner wants to look closer before the printer goes on. The printer's screen has Pause, Resume and Stop, and so does Bambu's own app. With spooled they would sit on the Now screen next to the progress that the card already shows.

An example from the shop. The hook coupon plate is at layer 40 and the owner sees from the phone that a hook has lifted at one corner. The owner taps Pause. The printer stops after its current move. The owner walks to the printer, presses the hook down and taps Resume. If the hook has come off, the owner taps Stop instead, and the run goes back to the queue.

The three commands go through Bambu Studio. The Studio driver presses Pause, Resume and Stop on Studio's Device tab, and the printer's next status report decides whether the command worked. [Commands through Bambu Studio](through-studio.md) owns how they are sent, judged and shown. [Sending commands to the printer](printer-commands.md) owns refusals, repeated taps, lost connections and who may send. Developer Mode stays off.

**Status.** built through the Studio driver in PR #133 (pause, resume and stop on the Now screen's printer card, and as assistant tools); the confirmation on Resume, the grams in the Stop sheet and the queue entry after a stop are proposed, not built · **Owns.** the three commands, their confirmations, and what they do to the print's record and the queue · **Needs.** the printer connection, the Studio driver on the owner's Mac · **Size.** medium

## Decision

Proposal: the Now screen's printer card shows Pause while a print is running, Resume while it is paused, and Stop while it is running or paused. Pause and Resume are one tap. Resume and Stop each ask for a confirmation that says what will happen.

Resume asks because the toolhead moves at once, the nozzle is hot, and the owner may have a hand inside. The confirmation reads "The head will move and the nozzle is hot. Is the printer clear?" and the button says "Resume". Stop asks because it cannot be undone. Pause does not ask, since a pause is the safe direction and a wrong tap costs little.

Proposal: after Stop, the print is recorded as cancelled, never as failed, and its queue entry goes back to queued with its ticks cleared. The owner then decides whether to print it again.

## Behaviour

1. **Pause.** Allowed while the printer reports a running print. The card shows "Pausing" and watches for the paused state. It waits up to 30 seconds, because the printer finishes its current move first. Thirty seconds is a proposal and not measured on our X2D.
2. **Resume.** Allowed while the printer reports a paused print and no printer error is showing. The confirmation appears. After it, the card shows "Resuming" and waits up to 30 seconds for the printer to report a running print.
3. **Stop.** Allowed while a print is running or paused. The confirmation names the plate, the progress and the grams used so far, for example "Stop hook-coupon at 34 percent? About 6 g is already printed. This cannot be undone." The button reads "Stop and cancel this print". The other button, Keep printing, is the large one and sits first. The card then shows "Stopping" and waits up to 60 seconds for the printer to leave its running state.
4. **Planned pause.** A pause that the slicer put into the file, for a magnet or a nut, looks the same to the printer as a pause by hand. The card says "Paused" in both cases. When spooled knows the file, it can say "Planned pause at layer 52" ([queue times](queue-times.md)). Otherwise it says only "Paused". Resume works the same.
5. **Paused by an error.** When the printer reports an error with the pause, the card shows the error in words and the error's own Resume and Stop ([printer errors](printer-errors.md)). The plain Resume is hidden, because an error that is not answered can pause the print again at once.

After a stop, the printer runs its own cancel routine and reports the print as ended. spooled's recorder already reads the printer's cancel codes and records a cancelled print. A stop sent from spooled adds the log row from [the command log](printer-commands.md), and the recorder uses that row as a second sign that the owner stopped it. Bambuddy keeps the same mark because on some printers the printer's own cancel routine reports a fault as it ends, which would otherwise read as a failed print.

## Edge cases

| Situation | What happens |
|---|---|
| The print finishes while the owner reads the confirmation | The confirmation is sent, the state check fails, and the owner reads "The print has already ended". Nothing is cancelled |
| The owner taps Pause and the printer's screen Pause at the same moment | The state is paused either way. The card reads "Paused" and the log says "Took effect" |
| The printer paused itself (filament ran out, an error) before the tap | Pause is refused with "Already paused". The card shows the reason from [printer errors](printer-errors.md) |
| The tap arrives while the printer is heating or levelling before the first layer | Pause and Stop follow the state the printer reports. Whether the X2D accepts a pause before the first layer is not checked on our X2D, so Pause is allowed only once the printer reports a running print |
| Resume is tapped and the print pauses again at once | The log shows "Took effect", then a state change to paused. The card shows why when an error came with it |
| Stop is tapped twice or from two phones | One stop is sent. The second joins the wait ([sending commands](printer-commands.md)) |
| Stop is sent and the connection drops before the printer reports the end | The row ends as "not known". The printer cancels anyway. After the reconnect the recorder sees a failed or cancelled print, and the stop row decides which |
| The server restarts after a stop was sent | The row stays. After the restart the first report shows the ended print, and the recorder reads the row as above |
| The server restarts before the stop was sent | Nothing was sent. The owner taps again |
| Stop is tapped on a print that Studio started and spooled has not matched to a plate | Works, because it needs only the state. The record has no plate and goes to review as printer prints with no plate do today |
| Stop is tapped before the first layer | The record is cancelled. The grams count is for [grams by layer](../records/grams-by-layer.md) to decide, and Bambuddy charges no filament for a print that stopped before its first layer |
| Stop is tapped on a print with a cooling bed and the owner wants the part | The printer's own cancel routine decides what the head does. The card says "Stopped. The part may still be on the plate" and the plate stays unticked ([plate clear](plate-clear.md)) |
| A pause lasts for hours | The nozzle and bed stay warm, and the printer may end the print by itself after a long pause. Not checked on our X2D. [Phone alerts](../eyes/phone-alerts.md) can warn after a set time |
| An assistant asks for a pause or stop | Sent like the owner's tap. The tool descriptions say to stop only when the owner asked ([commands through Bambu Studio](through-studio.md)) |
| The first report after a connection is not in yet | Buttons are hidden until the state is known, so no tap can act on a guessed state |
| The nozzle sides differ | Pause, resume and stop act on the whole print. Which nozzle was printing at the pause is not shown |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Printer control not set up | "Printer control is not set up" and the buttons are greyed | Nothing |
| Bambu Studio is not running, or the Mac is unreachable | The driver's reason, or "The Mac with Bambu Studio is not reachable" | The failed command, with Retry |
| The printer refuses | "The printer refused the command", with its reason when it gives one | A log row. The state stays as reported |
| No effect seen after the wait | "The printer has not changed state. Check the printer" with the state as last reported | A log row. Nothing is sent again by itself |
| The connection is lost | "The printer is not reachable" | A log row |
| The recorder cannot read the stop row | The print is recorded as the printer reports it, and the owner can change the outcome by hand | The print |

## Alternatives

- **Confirm every pause.** Safer against a mis-tap, but a pause is wanted fast, and a wrong pause is undone by one tap.
- **No confirmation for Resume.** One less tap, and a hand in the chamber is hit by a moving hot head.
- **Hold the Stop button instead of a confirmation sheet.** Quick on a phone, but the sheet can show the progress and grams, which the owner needs to decide.
- **Leave stopping to the printer's screen.** The owner is often not beside the printer, and the screen is the only place to cancel today.

## Consequences

- The owner can act on a print from the sofa or from work. A mistaken Stop still cannot be undone.
- The printer card gains three buttons and one confirmation sheet.
- A stopped print is recorded as cancelled the same way every time.
- Pause and Resume can be tapped remotely while someone stands at the printer. The confirmation on Resume is the only guard, so it must stay.

## Not in this feature

- Pausing by itself when a camera sees a failure: [failure spotting](../eyes/failure-spotting.md).
- Skipping one object and keeping the rest: [skip an object](skip-object.md).
- Answering the printer's error dialogs: [printer errors](printer-errors.md).
- Starting a print: [starting a print](start-print.md).

## How we know it works

- Pause on a running print shows the paused state within the wait, and the log says "Took effect".
- Resume shows the confirmation, and cancelling it sends nothing.
- Stop records a cancelled print, returns its queue entry to queued, and clears the entry's ticks.
- Two phones tapping Stop send one command.
- A stop with the connection cut shows "not known" and then the right record after the reconnect.
- On the real X2D through Studio: how long pause, resume and stop take to show, whether a pause before the first layer is accepted, and what the head does after a stop. None of these has been seen.

## Open

- The waits of 30, 30 and 60 seconds. They come from the first real timings.
- Whether Stop should also need a second tap from an owner who is watching the camera. The owner decides.
- Whether the printer ends a long pause by itself. Not checked on our X2D.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (pause, resume and stop), backend/app/services/print_control.py (the stopped-by-user mark), backend/app/main.py (marking a stopped print as cancelled), CHANGELOG.md (issue 3511)
- spooled: apps/api/src/domain/services/print-tracker.ts (cancel codes), apps/api/src/application/use-case/report-of-print.ts, docs/data-model-phase-2.md (queue entries after a failed or cancelled run), docs/frontend.md (Now screen)
