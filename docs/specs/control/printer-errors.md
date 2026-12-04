# Printer errors in words

The printer reports its faults as codes. HMS is Bambu's name for the printer's health messages, and each one has a code such as the four groups of four characters that the printer's screen shows. The screen turns the code into a sentence and offers buttons. Over the network the printer sends only the code, so an app that does not translate it shows a number.

An example from the shop. A print pauses at layer 30 while the owner is out. The owner's phone shows the printer card in red: "Paused: the filament has run out in the left nozzle. Load filament, then resume." Below it are Resume and Stop. The owner loads a spool at the printer, taps Resume on the phone, and confirms that the printer is clear. Without this feature the card says only "Paused", and the owner opens the printer's screen to learn why.

spooled reads two fields of the printer's report today, the error number and the failure reason, and uses them only to tell a cancelled print from a failed one. It shows no error to the owner and has no text for any code. The failure reason of a finished print belongs to [failure reasons](../records/failure-reasons.md). This file owns what the owner sees and presses while the error is on the printer. Commands go through [sending commands to the printer](printer-commands.md).

**The Studio route.** Every answer goes through Bambu Studio by way of the Studio driver ([commands through Bambu Studio](through-studio.md)). Resume and Stop are the Device tab's own Pause/Resume and Stop buttons, which the driver already presses. When the printer raises a fault, Studio's Device tab shows its own error dialog with the buttons Bambu chose for that code. Retry and Clear would be presses on that dialog. No recorded accessibility tree holds that dialog yet, so whether the driver can find its buttons is an open question below. Developer Mode stays off.

**Status.** the words are built, the answers are not · **Built.** the strip with no buttons, and the sentence in the phone alert · **Not built.** Resume, Stop, Retry and Clear, which need the Studio driver · **Owns.** the error strip on the printer card, the text of codes, and the four answers: Resume, Stop, Retry and Clear · **Needs.** the printer connection, the Studio driver on the owner's Mac for the answers · **Size.** large

## Decision

Proposal: an error strip on the printer card, shown whenever the printer reports a fault that stops or pauses a print, or a prompt that waits for an answer. It shows the sentence from a catalogue of Bambu's texts, the code in the printer's four-group form so the owner can match it with the printer's screen, and the buttons below.

Built, and different from the first proposal: spooled ships no catalogue. The API fetches Bambu's own table at run time from `https://e.bambulab.com/query.php?lang=en&d=<first three characters of PRINTER_SERIAL>`, the address Bambu Studio uses, and keeps it in memory for 24 hours (10 minutes after a failed fetch). Bambu Studio's `hms_*.json` files and Bambuddy's catalogue are AGPL-3.0, which stops us from copying them into a project with another licence. ha-bambulab is MIT, but its texts are Bambu's. Bambu states no terms for the endpoint, so fetching it is the one route that redistributes nothing. The table keys the printer's error number by eight hex digits and a health message by sixteen. The three-character model code leaves the server with each fetch. Without internet every code shows as the code. The first proposal follows, for what it says about size and gaps.

Proposal (superseded): the catalogue is a data file that ships with spooled, generated from Bambuddy's catalogue of Bambu Studio's texts, with Bambuddy's AGPL notice kept in a marked folder. Bambuddy's catalogue holds about 6,600 health messages and 1,800 print errors, in English only. It has per-model texts for eight printer families and none for the X2D, so the X2D uses the merged text. How many of the X2D's own codes the catalogue lacks is not checked. The catalogue's source files say some texts come from another project, ha-bambulab, whose licence has not been checked.

Proposal: a code with no text still shows. The strip says "The printer reported a fault that spooled has no text for" with the code, and the log keeps it. Bambuddy once hid such codes and a real fault vanished from view.

## Behaviour

**What shows.** A fault has a level: 1 stops the print, 2 pauses it, 3 is a notice. Level 1 and 2 always show. A level 3 notice shows only when it waits for an answer. Notices such as "the top cover is open" can stand for a whole print and are hidden. Low-numbered codes that Bambuddy treats as status messages are not faults and are never shown, and neither are the two codes the printer sends when the owner cancels, which are the cancel echoes that spooled's recorder already knows.

**Built so far.** The strip shows the printer's error number and every health message whose level is 1 or 2, because the report does not say which notices wait for an answer. Level 3 and 4 are hidden. The "command verification failed" refusal has no special case yet. The phone alert for a stopped print carries the sentence of the error number, and health messages raise no alert.

**What the buttons do.**

| Button | When | What is sent | Confirmation |
|---|---|---|---|
| Resume | The print is paused by a level 2 fault and the text does not say to power off | The plain resume of [pause, resume and stop](pause-resume-stop.md) | "Is the problem fixed? The head will move and the nozzle is hot." |
| Stop | A print is running or paused | The stop of the same spec | The stop confirmation |
| Retry | Proposed for filament faults where the printer's own dialog offers to try again | The printer's "continue" for the filament change | Names what will be retried |
| Clear | A notice or an ended print leaves a dialog on the printer | The printer's clear-error command | "This tells the printer the problem is solved." |

Retry is the least sure of the four. Bambuddy chooses its buttons from a table keyed by printer family, and that table has no entry for the X2D, so Bambuddy would show no buttons at all on our printer. spooled does not copy the table. Resume, Stop and Clear are offered by state. Retry stays hidden until real X2D errors show which codes offer it. spooled keeps a list of every code it has seen on the X2D, with the text and what the owner pressed, so the list grows from use.

**Faults that must not be answered from the phone.** Some catalogue texts say to power the printer off, for example a heatbed that may have a short circuit. For a code whose text contains a power-off instruction, spooled hides Resume and Clear, shows the text in the strip's first line, and leaves only Stop. The list of such codes is checked by hand when the catalogue is imported.

**The unsigned command fault.** When the printer reports that it refused a command because its check failed, something sent it an unsigned command. spooled never does. The strip shows it as "The printer refused an unsigned command from another program", not as a print fault. This was seen on our X2D on 2026-12-01. The catalogue's own text for it tells the owner to update Studio, which is wrong here, so spooled replaces it.

**Several faults at once.** The strip shows the worst first and a count: "2 faults". Resume sends one command, and it answers all pauses.

**After an answer.** The strip waits for the report to drop the fault or the print to resume, up to 30 seconds (a proposal, not measured). If the same fault comes back at once, the strip says "The printer paused again with the same fault", and the card shows it again.

## Edge cases

| Situation | What happens |
|---|---|
| The fault clears on the printer's screen | The next report has no fault, and the strip goes. The log says "state changed at the printer" |
| The fault arrives while spooled is offline | The first full report after the reconnect shows it. The strip says "reported at hh:mm" using the report's time |
| spooled restarts during a fault | The first full report brings the fault back. Nothing is stored for the strip |
| A report carries only the error number and no list | The strip keeps the list it had. Bambuddy keeps a number-only fault when a list arrives without it, and drops it when the number goes to zero |
| A fault code is new to the catalogue | The strip shows the code with no text. The code goes into the list of codes seen |
| The wrong build plate type pauses the print | Plain Resume may pause again at once with the same fault. Bambuddy has a separate "ignore and resume" for this and it solved a loop. Whether this can happen with our plates is not known, because nothing shows whether several plates share one plate code, such as P0101. Not sent in the first version, and the strip says "Fix the plate, or press Resume on the printer's screen" |
| Two phones press Resume | One command, one wait ([sending commands](printer-commands.md)) |
| An assistant presses Resume or Clear | Refused. Assistants read the strip and the log only |
| The owner presses Resume on the printer's screen | The strip goes when the printer resumes. The log has a state change with no sender |
| The fault is a filament run-out and the owner has not loaded filament | Resume is shown with the text "Load filament first". The confirmation asks if filament is loaded |
| The fault names a slot that the owner moved in spooled | The text is shown as the printer wrote it. spooled does not rewrite text |
| A fault is on the printer and no print runs | The strip shows it. Clear is offered. Resume and Stop are hidden |
| The print ended with a fault | The strip stays until the owner presses Clear or the printer drops the fault. The failure reason is recorded with the run ([failure reasons](../records/failure-reasons.md)) |
| A fault names a nozzle side | The text is shown as written. Naming left or right from the code is not checked on our X2D |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The catalogue file is missing or unreadable | The strip shows codes without text, and the log says the catalogue is missing | The codes |
| The answer is refused | The printer's reason, and the strip stays | A log row |
| The answer is not seen to work | "The printer still shows the fault. Check the printer" | A log row |
| Printer control not set up, or Studio not running | "Printer control is not set up", or the driver's reason. The buttons are greyed. The strip still shows text | Nothing |

## Alternatives

- **Show the code only.** Easy, and the owner then needs a table or the screen.
- **Look codes up on Bambu's wiki when a fault appears.** Always current, but the wiki refused automated reading in November 2026 and the lookup needs the internet.
- **Copy Bambuddy's button table.** Gives exact buttons for other printers and none for the X2D.
- **Offer every button for every fault.** Pressing Resume on a fault that says "power off" is dangerous.

## Consequences

- The printer card shows a red strip and the owner learns why a print paused without going to the printer.
- A catalogue of about 1.3 MB must be updated by hand when Bambu changes its texts.
- The log of seen codes becomes the first real data on what the X2D reports.
- A fault text is Bambu's, in English. A Japanese text is open.

## Not in this feature

- The failure reason stored with a print: [failure reasons](../records/failure-reasons.md).
- A phone alert when a fault appears: [phone alerts](../eyes/phone-alerts.md).
- Wrong filament in a slot: [wrong material warning](../spools/wrong-material-warning.md).
- Starting a print again after a failure: [starting a print](start-print.md).

## How we know it works

- A paused print with a run-out shows the sentence, the code, Resume and Stop.
- A code with no text shows with the code.
- A fault whose text says to power off shows only Stop.
- A cancel echo shows nothing.
- The unsigned command refusal shows its own sentence, not a print fault.
- On the real X2D through Studio: which codes the printer sends for a run-out, a wrong plate and a clog, what Studio's error dialog offers for each, and whether Retry exists. None of this has been seen.

## Open

- Whether Studio's error dialog exposes Retry and Clear as buttons the driver can find. No recorded tree shows the dialog. Until a fault is captured, Retry and Clear are not built. The owner decides whether to capture one on purpose.
- Whether Japanese texts are wanted. The owner decides. Bambu Studio has more languages, and Bambuddy ships English only.
- Whether a Resume without confirmation is acceptable for notices. The owner decides.
- Which codes to put on the power-off list. Checked by hand at import.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (reading faults, executing an answer), backend/app/services/hms_errors.py, backend/app/services/hms_actions.py, backend/app/data/hms_catalog.json, backend/app/data/hms_actions.json, frontend/src/components/HMSErrorModal.tsx, CHANGELOG.md (issues 2728, 2732, 1869, 3487)
- spooled: apps/api/src/domain/services/print-tracker.ts, apps/api/src/infrastructure/printer/report.ts
- fab repository: docs/making/setup.md (the refusal seen on 2026-12-01)
