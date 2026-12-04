# Sending commands to the printer

spooled only listens to the printer today. It reads the printer's status reports, asks once for a full report when the connection opens, and sends nothing else. Every control feature (pause, skip an object, start a print) needs the same four things before it can send anything: to know that the printer accepts commands, to notice a refusal, to learn whether a command worked, and to avoid sending an old or repeated command by accident. This file owns those four things. The other control specs link here and do not repeat them.

The X2D obeys only commands that Bambu's own software signs, and Developer Mode stays off. The owner settled this on 2026-12-04: spooled never assumes Developer Mode and never sends an unsigned command. On 2026-12-01 one unsigned command (setting an AMS slot's filament) reached our X2D, and the printer refused it and raised its "command verification failed" error. Every command now goes through Bambu Studio by way of the Studio driver ([commands through Bambu Studio](through-studio.md)), which presses the Device tab's buttons. Bambuddy's source and changelog show that Bambu printers often send no answer to a command at all, and that a refused command can look exactly like a healthy printer. Bambuddy had a user whose temperature changes reported success for a day while the printer ignored every one.

An example from the shop. The owner taps Pause on the phone. The button shows "Pausing". Four seconds later the printer's status says paused, and the button becomes Resume. If the status had not changed after fifteen seconds, the card would say "The printer did not pause", and the owner would know to look at the printer instead of tapping again.

**Status.** built for pause, resume, stop and start through the Studio driver ([commands through Bambu Studio](through-studio.md)); the command log below is proposed, not built · **Owns.** how a command is sent, judged, logged and limited; what a missing Studio control means; who may send what · **Needs.** the printer connection, the Studio driver on the owner's Mac · **Size.** large

## Decision

One command service inside the API server is the only sender, and it sends only through the Studio driver. The web app and the assistants' tools ask the service. They never reach the printer themselves. The printer connection stays read-only: it carries the status reports that judge a command, and nothing is written to it.

Proposal: a command is judged by the status the printer reports afterwards, never by an answer to the command. Bambuddy sends pause, resume and stop with no usable message number, so no answer can be matched to them. The service sends, then watches the status for the effect the command should have. Each spec names the effect and the wait. Fifteen seconds is the proposed default and is not measured on our X2D.

Proposal: a command is sent at most once, on the connection that is open when the owner taps. A command is never held while offline and never sent after a reconnect.

## Behaviour

**A command exists only where Studio has a control for it.** The Studio driver presses buttons on Studio's Device tab and in its dialogs. A feature whose job has no button in Studio is not built, and its spec writes that as an open question for the owner. spooled never falls back to a command of its own.

1. **Set up.** The driver's address and token are in the server's settings, and the driver's self-check says it found the feature's control. Commands are sent.
2. **Not set up.** Every control is greyed and the card says "Printer control is not set up".
3. **Control missing.** The driver's self-check did not find the control, for example after a Studio update renamed a button. That one command is refused before it is sent, with the driver's reason.
4. **A refusal is still read.** If the printer ever reports "command verification failed", something sent it an unsigned command. The strip shows that in words ([printer errors](printer-errors.md)), and spooled sends nothing differently.

**Before every send, the service checks four things in this order.**

1. The driver is set up and has the control, as above.
2. The connection is open and the last report is under 60 seconds old. Sixty seconds is Bambuddy's limit for a connection that has gone quiet. A connection that is open but quiet counts as lost.
3. The printer's state allows the command. Pause needs a print that is running, resume needs a paused print, and so on, as each spec says. A state spooled does not know is not a state that allows anything.
4. No other command that changes the print is still waiting for its effect (see the two-phone case below).

A command that fails a check is not sent. The owner reads which check failed in words, and the log keeps the attempt.

**After a send,** the card shows the command as waiting. The service watches the reports. It ends the wait in one of five ways, and the log and the card use these words:

| Outcome | Meaning |
|---|---|
| Took effect | The status shows what the command should cause |
| Refused | The printer answered with anything but success, or reported its "command verification failed" error |
| No effect seen | The wait ended and the status did not change. The printer may have ignored the command |
| Not sent | A check failed before sending |
| Not known | The connection dropped or the server restarted before the wait ended |

"No effect seen" never means the command failed. The wording says "not seen", and the card shows the printer's state as last reported, so the owner decides.

## Edge cases

| Situation | What happens |
|---|---|
| The owner taps the same button twice | The second tap joins the first wait and sends nothing. The button on that phone is also disabled while the wait lasts |
| The state already matches, such as Pause on a paused print | Not sent. The card says "Already paused" |
| Two phones tap the same command together | The first is sent. The second joins its wait and shows the same outcome |
| Two phones or an assistant send opposite commands together, such as Pause and Resume | The first is sent. The second is refused while the first waits, and says who sent the first |
| The connection drops after the send | The outcome is "not known". Nothing is sent again after the reconnect, and the owner reads the printer's state |
| The connection drops before the tap | Not sent. "The printer is not reachable" |
| spooled's server restarts after the send | Open waits end as "not known": the command is kept in Postgres, and at start the server settles it as failed with kind ServerRestarted. The printer carries on with what it was told. The first report after the restart shows the truth |
| The owner presses a button on the printer's screen at the same moment | The status shows what happened, and the log shows "No effect seen" or "Took effect" depending on the end state. A command and a touch that agree count as one effect |
| Another program sends a command, such as Claude's own printer tools in this workspace or Bambu Studio | spooled does not see the command. It sees the state change and logs it as "state changed at the printer". An unsigned command from such a program is refused by the printer |
| Something changes the state with no command from spooled, such as a pause from Studio, the printer's screen or a filament run-out | The log records "state changed at the printer" with the old and new state and no sender, so the history of a print has no gaps |
| The first report after a connection says the print is running | Fine. Commands use the state, not a memory of who started the print |
| A print was started from Studio and spooled does not know its plate | Pause, resume, stop and speed still work, because they need only the state. Skip needs the object list and may not work |
| A command names a nozzle | The card and the log use the words left and right. The numbers inside a message are for the code, and Bambuddy's numbering for the right and left nozzle is opposite to the intuitive one, so the builder tests both on the X2D |
| The status report is partial | A missing field is not a change. Only a field that is present and different counts as an effect |
| The access code changed on the printer | The connection fails, and every command is "Not sent: the printer is not reachable". Fixing the code is a setup task, not a command |

## Who may send what

Every API key already has a name: web, moss, muse and claude. The name is available to each request, and rows do not store it today. The command log stores it.

Proposal, by what a command can do:

| Kind | Commands | Web (the owner) | Moss, Muse, Claude |
|---|---|---|---|
| Changes a print | pause, resume, speed, skip an object | Yes, one tap | No |
| Heats, moves or destroys | stop, temperatures, clear errors and retry, start a print | Yes, with a confirmation that names what will happen | No |

Assistant commands are off until the owner switches them on, and the switch names which assistant. Assistants can read the command log and the printer's state. Whether an assistant should be able to ask for a pause that the owner then approves on the phone is open.

spooled never sends a command by itself. The two exceptions are features the owner switches on one by one, such as starting the next queued print at a set time ([queue times](queue-times.md)), and each of those is named in its own spec. Every command in the log has a sender, and "spooled itself" counts as a sender.

Developer Mode stays off. spooled never asks the owner to turn it on.

## The command log

Commands never go through the queue of [events and actions](../records/events-and-actions.md). Only their outcomes are saved there as events.

Every attempt is logged, including the ones never sent. A row holds the time, the sender, the command and its values in words, the printer's state before, the outcome, the printer's own words if it gave a reason, and the time the outcome was known. The log never holds the access code or the printer's serial number.

The log is a page on the phone, newest first, one line per command, and a tap opens the row. The owner reads it when something odd happened to a print. The assistants can read it too. Proposal: keep rows for 180 days. The number is a guess.

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The driver is not set up, or lacks the control | "Printer control is not set up", or the driver's reason | A log row, "Not sent" |
| The driver says the command failed | The driver's reason, such as "Bambu Studio is not running" | A log row with the reason |
| The log row cannot be written | The command is not sent. "Could not record the command" | Nothing |
| The driver cannot be reached | "The Studio driver is not reachable" | A log row, "Not sent" |

The command is never tried again by itself. Bambuddy's changelog (its issue 3454) tells why: after a dropped connection it re-sent every command that had gone unanswered, and a Stop from hours earlier cancelled a print four hours in. In its other reports an old print start and an old resume came back the same way.

## Alternatives

- **Developer Mode and unsigned commands.** Needs LAN Only Mode, which cuts off Bambu Handy and the cloud. The owner ruled it out on 2026-12-04.
- **Treat the printer's answer as the proof.** Simple, but pause, resume and stop come with no usable answer.
- **Hold commands while offline and send them later.** Convenient, and exactly how a print got cancelled by an old Stop. Never.
- **Let each feature talk to the printer.** Fastest to build. The refusal, repeat and log rules would then exist five times and disagree.

## Consequences

- Every control feature gets the same words for refused, ignored and unknown.
- Commands stop while the Mac with Studio sleeps. The card says so.
- A restart of the server during a command ends the wait as "not known", stored as a failed command with kind ServerRestarted.
- The stdio server that Claude's local tools use has no printer connection today, so a command sent through it is "Not sent: this server has no printer connection". Assistants send commands through the HTTP tool server only.
- A merge to main deploys and restarts the server. A deploy during a stop's wait cannot cancel a command already sent, and the log row will read "not known".

## Not in this feature

- The commands themselves: [pause, resume and stop](pause-resume-stop.md), [speed and temperatures](speed-and-temperatures.md), [skip an object](skip-object.md), [printer errors](printer-errors.md), [starting a print](start-print.md).
- Alerts on the phone when a command fails or a state changes without spooled: [phone alerts](../eyes/phone-alerts.md).
- Sign-in, users and groups. One owner, with named keys, is enough.

## How we know it works

- A command whose Studio control is missing is not sent and the log says why.
- Two taps in a row send one command. Two phones tapping the same command send one.
- Pause then an immediate Resume from another key: the second is refused naming the first sender.
- Cutting the printer's network after a tap and restoring it sends nothing new.
- Restarting the server during a wait ends the row as "not known" and sends nothing.
- On the real X2D through Studio: how long pause, resume and stop take to show in the printer's report. None of this has been seen.

## Open

- Fifteen seconds as the wait. The owner decides after the first real measurements.
- Whether assistants may ask for a command that the owner approves on the phone. The owner decides.
- Whether the log's 180 days is enough. The owner decides.
- What the X2D answers to a command that it accepts. Not seen on our X2D.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (refusal handling, stale connection limit, dropping old commands after a reconnect), backend/app/services/print_control.py, CHANGELOG.md (issues 2732 and 3454)
- spooled: apps/api/src/infrastructure/printer/studio-driver.ts, apps/api/src/infrastructure/printer/bambu-feed.ts, apps/api/src/infrastructure/printer/report.ts, apps/api/src/application/use-case/follow-printer.ts, apps/api/src/presentation/mcp/printer-tools.ts, docs/data-model-phase-2.md (API keys), and in the fab repository docs/making/setup.md (the refusal seen on 2026-12-01)
