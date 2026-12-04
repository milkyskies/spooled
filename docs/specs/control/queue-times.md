# Finish times, timed starts and planned pauses

A queue of prints is a plan for the day, and the plan needs times. When will the plate in the printer finish? When will the next one finish if it starts right after? Can the next one start at 22:00 so the plate is done by morning? Will the printer stop by itself at layer 52 to wait for a magnet?

An example from the shop. The hook coupon plate is running and shows "Finishes 16:40". Behind it wait two more runs. The queue shows "Second run finishes 20:15, third run 23:50", and the third run is marked "after the due date" for an order due tomorrow morning. The owner moves a shorter run ahead of the long one, and the times shift at once.

spooled plans the queue around the owner's hours. A queued run starts only inside those hours, after a gap for clearing the plate, and spooled picks the order itself. Each queued run shows its planned start and finish, the same numbers on the day strip and in the queue. It still ignores planned pauses and the speed mode. It has no start at a set time, and it sends no command. Every command here goes through [sending commands to the printer](printer-commands.md).

**The Studio route.** Finish times and planned pauses send nothing: they come from the printer's reports and the stored sliced file. A timed start is the same start as [starting a print](start-print.md), through Bambu Studio by way of the Studio driver: at the set time spooled asks the driver for print-prepare, compares the slots, and asks for print-send. Studio's Send print job dialog has no start time of its own, so spooled holds the time. Developer Mode stays off.

**Status.** the plate gap, the owner's hours, the planned order and the finish times of queued runs are built. The timed start is not built, and the owner does not want it. Planned pauses and the speed mode are not built · **Owns.** the finish time of the running print and of each queued run, the start at a set time, and the planned pauses of a file · **Needs.** the printer's reports for the running print. The stored file for planned pauses. The Studio driver on the owner's Mac and the stored file for a timed start · **Size.** medium for the times, large for the timed start

## Decision

Decided by the owner on 2026-12-04. The queue planned runs back to back with no gap, so the day strip showed starts at 02:00. A print can run while the owner sleeps, but only the owner can clear the plate and start the next one. In the owner's words: "I am NOT going to go get stuff at 2am".

1. **The gap.** Runs are planned with a gap between them for clearing the plate. The gap is a setting, 15 minutes to start with. Built.
2. **The owner's hours.** 10:30 to 23:30, Japan time. A run may only start inside the hours. It may run and finish outside them. A start on 23:30 itself is still inside. Built.
3. **Automatic order.** spooled orders the queue itself. Due dates come first: no run finishes after its due date when some order would avoid it. Then each night is filled: the last start before 23:30 goes to the longest run that still keeps every due date, and the short runs fall in the daytime. A run that no order inside the hours can finish in time is marked late, with its order named. Built.
4. **The owner's drags win.** Dragging a run in the queue pins it to that place in the order. Dragging a run on the day strip pins its start to "not before" the time it was dropped on, snapped to 15 minutes. The planner arranges every unpinned run around the pins. A pinned run shows a pin, and "Let spooled plan" removes the pin. A drag on the strip works with a mouse, and with a long press on a phone. Built.
5. **Settings.** The owner changes the hours and the gap in Settings. An assistant changes them through the UpdateSettings MCP tool. Both live in the settings record. Built.
6. **The day strip** shades the night outside the owner's hours as "you're away", and shows time inside the hours that the printer waits for a pinned run as an empty "idle" block. Built.
7. **No timed start.** The owner does not want the printer starting itself, so the timed start below stays a proposal and is not built.

The planner is one pure function in apps/api/src/domain/services/queue-planner.ts. Its tests hold the owner's cases: six 1 h 35 m runs from 17:55 never start between 23:30 and 10:30, a 7 h run takes the last start before 23:30, a run due tomorrow is never pushed late to fill a night, a run pinned on the strip at 14:00 starts at 14:00, and a print that ends at 01:00 makes the next start 10:30.

The proposals below came before the decision.

Proposal: every run in the queue and the running print show a finish time. The running print takes its finish from the printer's own remaining time. A queued run starts counting at the finish of the run before it, plus a gap for clearing the plate. The estimate states the planned pauses it knows of and says when it does not.

Proposal: the gap between two runs is a setting, not a guess. Its first value is 15 minutes, a placeholder the owner replaces with a real figure after clearing a few plates. No such figure has been measured here. Built on 2026-12-04.

Proposal: a start at a set time is a separate switch for each run, off by default. The owner chooses a run, and a time, and confirms on the same sheet as [starting a print](start-print.md), with a stronger line: "The printer will heat and move at 22:00 while you may be away." It is the one case where spooled starts a print without a tap at that moment. The tap is the switch, and the sheet says so.

Proposal: a timed start sends only when every check of the start sheet passes at that moment, including that the plate is cleared ([plate clear](plate-clear.md)). A failed check cancels the start and tells the owner. "Print anyway" does not exist for a timed start, because nobody is there to read the warning.

Proposal: planned pauses come from the sliced file. spooled shows them in the finish time, announces the next one ahead, and tells a planned pause from a fault.

## Behaviour

**Finish of the running print.** The card shows the printer's remaining minutes added to the time of the report. The printer rescales its estimate when the speed mode changes, and Bambuddy treats a figure worked out from the slicer's numbers as valid only in Standard mode ([speed and temperatures](speed-and-temperatures.md)). When the mode is not Standard, spooled uses only the printer's number and marks it "estimate changes with speed". A paused print has no finish: the card says "Paused at 14:20".

**Finish of queued runs.** Built on 2026-12-04, inside the owner's hours. Each run's finish is the previous finish plus the gap plus the run's own minutes, moved to the next opening of the owner's hours when the gap ends outside them. The first queued run counts from the running print's finish, and from now when nothing runs. A run's own minutes come from its sliced plate, as today. When the previous run is a repeat after a failure, the sheet counts the repeat, not the failed one.

**Due dates.** A run whose finish falls after the order's due date is marked late. The wording is the owner's own ("after the due date"), with the order named. The plan that adds runs for missing items belongs to [owed prints](../records/orders-owed-prints.md).

**Timed start.**
1. The owner opens a queued run and taps "Start at a time".
2. The sheet shows the start sheet's checks as they stand now, the time, and the finish that follows.
3. The owner confirms. The run shows "Starts at 22:00".
4. At 22:00 spooled reads fresh state, repeats every check, and sends the start only if all pass. The command goes through the start of [starting a print](start-print.md), unchanged.
5. A pass is logged with the sender "spooled itself, at the owner's request". A failure is logged with the check that failed, and the owner is told.

**Planned pauses.** The sliced file holds pauses as lines the printer follows, such as a magnet insertion. Bambuddy finds them by reading those lines in the file, and keeps a layer for each. The sheet before the start says "Pauses at layer 52". During the print the card says "Planned pause at layer 52, in about 20 minutes", and when the printer pauses there the card says "Planned pause: insert the magnets, then resume". Resume uses the plain resume of [pause, resume and stop](pause-resume-stop.md), with its confirmation. The heads-up comes five minutes before, which is Bambuddy's default, with 1 to 120 minutes allowed there. Bambuddy remembers which layers it has warned about for each run, and spooled does the same, so a restart does not warn twice.

## Edge cases

| Situation | What happens |
|---|---|
| The printer is offline | The running print's finish is not known. The card shows the last one with "as of 14:05" |
| The running print was started on Studio | Its finish comes from the printer's report. Queue estimates still count from it |
| The remaining time is missing in a report | The last good figure is kept and aged. A figure over a minute old is shown as "about" |
| The owner changes the speed during the print | The finish moves when the printer reports a new remaining time. Until then the card says "estimate changes with speed" |
| A print fails or is cancelled | The queue recounts from now. The run returns to the queue and counts again |
| Planned pauses are unknown (no stored file) | The estimate omits them and says "pauses not counted" when the owner knows of one |
| The owner takes hours to resume a planned pause | The finish moves later while the printer is paused. The queue shows the new times |
| A timed start falls during another print | The start is not sent. The log says "printer busy", and the owner is told |
| A timed start falls while the server is down | On the next start spooled finds it overdue and does not start. It tells the owner "The 22:00 start was missed". It never starts late by itself |
| A timed start falls while the Studio driver is unreachable or Studio is not running | Nothing is sent and the owner is told with the driver's reason. Nothing is retried |
| The plate is not cleared at the time | The start is cancelled with "Plate not cleared" |
| The connection is lost at the time | Nothing is sent. The owner is told. Nothing is retried |
| Two phones set different times for one run | The later one replaces the first, and the log shows both |
| An assistant asks to schedule a start | Refused. The owner's tap is the switch |
| The owner starts another print before the timed one | The timed start is cancelled by the busy check, and the owner is told |
| A slot's spool changed since the owner confirmed | The checks run again at the time. A failed check cancels |
| The owner cancels the timed start | The run returns to "queued", with its ticks as they were |
| The spool runs short before the planned time | The filament check fails at the time and cancels the start |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The time is already past | "That time has passed" | Nothing |
| The file for the run is missing | "spooled has no file for this plate" | A log row |
| A check fails at the time | The failed check by name | A log row, "Not sent" |
| The start is refused | The printer's reason | A log row |
| No effect seen | "The printer did not start at 22:00. Check the printer" | A log row |

## Alternatives

- **No timed start, only finish times.** Safest. The owner starts every print on the way past. This is the first version, and the timed start can follow later.
- **Start when the printer is idle and the plate is marked cleared, with no time.** Closer to Bambuddy's queue. Starting the moment a tick lands is hard to predict, so no.
- **A start on a timer with "Print anyway" allowed.** A start at night with a known failed check is the case this feature must prevent.
- **Take the run's minutes from the slicer, not the printer.** The printer's number is the truth for the running print, and the slicer's number serves queued runs.

## Consequences

- The queue and the due dates become more honest, and the owner can plan the evening.
- A timed start is a command sent while nobody holds the phone, so its checks, its log and its failure messages carry more weight than any tap.
- The finish times are only as good as the plate gap, which is a guess until measured.
- Planned pauses need the sliced file. Without it the first version cannot know them.

## Not in this feature

- Alerting the owner at the finish or at a pause: [phone alerts](../eyes/phone-alerts.md) and [lock screen countdown](../eyes/lock-screen-countdown.md).
- The plan that decides what to print next: [owed prints](../records/orders-owed-prints.md).
- Reading pauses and layers out of the file for display: [G-code preview](../upkeep/gcode-preview.md).
- The start itself, its sheet and its checks: [starting a print](start-print.md).

## How we know it works

- A run behind a running print shows a finish that moves when the running print's remaining time moves.
- A late run is marked against its order.
- A timed start with a failed check sends nothing and tells the owner.
- A server restart across the start time starts nothing late.
- A planned pause shows its heads-up once, also across a restart.
- On the real X2D through Studio: how long clearing a plate takes, whether the printer's remaining time is trustworthy across speed modes, and whether the planned pause lines in our files behave as Bambuddy expects. None of this has been seen.

## Open

- Whether a timed start is wanted at all. The owner said no on 2026-12-04, so it stays unbuilt.
- The value of the plate gap. The owner measures it.
- The heads-up before a planned pause, five minutes. The owner decides.
- Whether a timed start may begin before the owner has ticked the plate cleared, if a camera check says the plate is empty. This spec says no.

## Sources

- Bambuddy: backend/app/services/print_scheduler.py (the hold until a set time), backend/app/services/pause_eta.py (planned pauses and the warning), backend/app/services/bambu_mqtt.py (remaining time), CHANGELOG.md (the entries on scheduled starts)
- spooled: apps/api/src/domain/services/queue-order.ts, docs/data-model-phase-2.md (queue entries, due dates)
