# Events and actions

A print that ends sets off several pieces of work. The print is recorded, the grams are settled, the queue moves on, the phone gets an alert, and a video is made. Each piece can fail by itself. The printer can refuse the file, the internet can be down, and a deploy can restart the server halfway.

With this feature, spooled saves what happened as an event, and saves the work that follows as actions. An action that fails is tried again by its own rule, survives a restart, and ends in a state the owner can see. Example: the hook-coupon plate ends while the internet is down. spooled saves "print ended" with three actions. The grams are settled at once, the alert waits and is sent when the internet returns, and neither holds up the other.

Today spooled stores a print at its start and its end in one table, and one handler settles ended prints in order, with retries that survive a restart ([running prints](../../data-model-phase-2.md#running-prints)). Nothing else that follows an event is saved or shown. Every merge to main deploys, so restarts are normal.

**Status.** built in part, see [As built](#as-built) · **Owns.** how an event is saved, how the work that follows is run, tried again, given up and shown · **Needs.** nothing · **Size.** medium

## As built

- Two events are saved, `print_started` and `print_ended`, each in the transaction of the change it reports. [Events, actions and kept sliced files](../../data-model-phase-2.md#t-events-actions-and-kept-sliced-files) owns the tables, the claim and the waits.
- One kind of action exists, `move_queue_entry`, which moves the queue entry of a started plate to printing. It replaces the direct call the listener made.
- Grams of an ended print are still settled by the handler of [running prints](../../data-model-phase-2.md#running-prints), not as an action. Alerts, photos and videos are not actions either.
- The only "too late" rule is that an action ends as too late when its print is no longer on the printer. It is not shown to the owner. No deadline is built.
- Nothing deletes events or actions.
- The owner sees the actions that gave up on the Now page, with Try again and Skip. The assistants read actions and events and cannot change them.
- Nobody has run this against the real X2D.

## Decision

Proposal: two kinds of record in spooled's own database.

- **An event** is a fact that already happened, named in the past tense: print started, print ended, printer stopped on a problem, problem cleared, spool assigned. It is saved once and never changed.
- **An action** is work to be done because of an event: settle the grams, send an alert, take a photo, make a video. It has a state, and the state changes until it ends.

Proposal: a small queue inside Postgres runs the actions, in the server that already runs. Redis, RabbitMQ and Kafka are not used. Effect, the library spooled is built on, ships such a queue, and the installed version has the needed parts: growing waits between attempts, locks that expire when a server dies, and protection against queuing one item twice. Effect marks that part as unstable, so spooled keeps it behind its own small boundary and pins the version.

Proposal: spooled keeps its own record of each action, and the queue holds only a pointer to that record. The owner's screen, the history and the meaning of each state then belong to spooled, and the queue can be replaced.

Proposal: the event, the change it causes in the records, and its new actions are saved together or not at all. Nothing is sent to the outside while they are being saved.

Proposal: which event leads to which actions is one complete match over every kind of event, in pure code. The printer's report goes in, and a list of events comes out. An event goes in, and a list of actions comes out. Only the last step touches the world. A new kind of event does not build until every match names it.

### Two classes of action

| Class | Examples | Tried again | Survives a restart |
|---|---|---|---|
| Safe to repeat | settle grams, send an alert, take a photo, make a video, check stock | Yes, by its own rule | Yes |
| Send once | pause, resume, stop, light, temperatures, start a print | Never | Only its record survives. The command itself never waits |

A printer command does not go through the queue. The owner's tap goes straight to the command service in [sending commands to the printer](../control/printer-commands.md), which checks, sends once and judges the result. The command and its outcome are saved as events, so a print's history reads as one list. Bambuddy's issue 3454 shows why the classes stay apart: after a dropped connection it sent every unanswered command again, and a Stop from hours earlier cancelled a print four hours in.

A timed start is a send-once action with an exact time. When the time passes while the server is down, it ends as "missed" and never runs late ([queue times](../control/queue-times.md)).

No event leads to a printer command by itself. The exceptions are the features the owner switches on one by one, each named in its own spec.

### The states of an action

| State | Meaning |
|---|---|
| Waiting | Saved, not started, or waiting for its time |
| Running | One worker has it |
| Trying again | The last attempt failed. The record names the reason and the next time |
| Done | Finished, with its result in words |
| Gave up | The attempts ran out, or the failure cannot get better by waiting |
| Too late | Its deadline passed, such as a photo of a plate that is already cleared |
| Cancelled | The owner stopped it, or the thing it was for is gone |

### What each kind of action must state

A kind of action is not built until all six are written down.

1. What makes a repeat harmless.
2. How many attempts, and the waits between them.
3. Its deadline, or that it has none.
4. Which failures are worth another attempt, and which end it at once.
5. What the owner is told when it gives up.
6. What is kept when it gives up.

The first kinds, with numbers that are proposals:

| Action | Why a repeat is harmless | Attempts | Deadline | When it gives up |
|---|---|---|---|---|
| Settle the grams | The print holds one set of grams. A repeat replaces it and takes the difference from the spool, never the whole again | 10 over about an hour | None | The plate's own grams are kept, and the print is flagged for review |
| Move the queue entry | The entry is already in that state | 10 over about an hour | None | The print is flagged for review |
| Send an alert | One alert per event and phone. A repeat replaces the alert on the phone | Growing waits | 15 minutes, owned by [phone alerts](../eyes/phone-alerts.md) | The alert list says "not delivered" |
| Take the end photo | One end photo per print | 3 | 20 seconds for the alert, owned by [phone alerts](../eyes/phone-alerts.md) | The print has no end photo |
| Make the timelapse | The video is written to a new file, and swapped in when it is whole | 2 | 24 hours, while the frames are kept ([timelapse](../eyes/timelapse.md)) | The print's page says the video could not be made |

## Behaviour

1. The hook-coupon plate ends. spooled saves "print ended", closes the print record and saves its actions, all together.
2. Workers take the actions. Slow work such as a video has its own worker, so an alert never waits behind it.
3. The print's page shows a short history: "14:13 started", "15:10 ended", "15:10 grams settled, 17.27 g", "15:11 alert sent".
4. An action fails and is trying again. The history line says "Alert not sent yet, next try 15:13". Nobody is alerted about it.
5. An action gives up. The Now screen shows one line, "1 thing needs you". A tap opens it.
6. The open action shows what it was for, the last reason in plain words, and two buttons: Try again and Skip. Try again starts a new round of attempts. Skip ends it as cancelled.
7. The owner fixes the cause and taps Try again. The line goes away when the action is done.

An action reads the records as they are when it runs, not as they were when it was saved. An owner's edit in between is respected.

When one action needs another's result, the second is saved when the first is done. Nothing depends on the order in which two waiting actions happen to run.

## Edge cases

| Situation | What happens |
|---|---|
| The printer repeats the same end in every report | The event has a key made from the print and what happened. The second one is already saved, so nothing follows |
| Two servers run for a moment during a deploy | Both may see the same report. The key lets one save the event. A lock lets one worker take an action. Whether a deploy overlaps two servers is not checked, and the design does not depend on it |
| The server stops in the middle of an action | The lock expires after two minutes, which is Effect's default, and another worker takes it. The stopped attempt counts as one |
| The server stops after the work and before it is marked done | The action runs a second time. This is why every queued kind must be harmless to repeat |
| A deploy changes what an action means | The record keeps its kind and version. A kind the new server does not know ends as "gave up" with "from an older version", and is shown to the owner |
| The server is put back to an older version | The same. Nothing is thrown away |
| One action always fails | It gives up after its own attempts. Others run on |
| Every action of one kind fails, such as alerts with no internet | Each follows its own rule. The Now screen shows one line for the kind, not one per action |
| The server is down for hours and returns with many alerts waiting | Each alert's deadline has passed, so they end as "too late" in the alert list. One summary may be sent, owned by [phone alerts](../eyes/phone-alerts.md) |
| A print ends while the server is down | No event was seen. The first report afterwards leads to "print ended, seen late" by the rules in [save a print when it starts](save-print-at-start.md) |
| The database is down when the event arrives | The event is kept in memory, in order, and saved when the database returns. A restart before that loses it, and the next report is used as above |
| The owner deletes a print with waiting actions | Its actions are cancelled in the same save |
| The owner answers "needs a look" while the grams are being settled | The answer and the grams are separate fields. Both are kept |
| Two phones tap Try again together | One new round starts. The second phone shows it |
| A phone taps Skip while a worker is running the action | The worker finishes. The card shows Done if it succeeded, and Cancelled if it failed |
| An action is cancelled while it waits | The worker reads the record first, sees Cancelled and does nothing |
| The clock of the server is wrong | Waits use the database's clock, so attempts stay in order. Times shown to the owner are wrong by the same amount |
| An action that does its work twice would cost money or filament records | It is not allowed in the queue until its repeat is harmless |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The event cannot be saved | After five minutes, "spooled cannot save what the printer reports" on the Now screen | The event in memory, tried again until it is saved |
| The actions cannot be saved with the event | The same, because they are saved together | Neither, then both |
| An attempt fails and may get better (no internet, printer busy, time ran out) | Only the history line | The reason and the next time |
| An attempt fails and cannot get better (the file does not exist, the phone was removed) | "1 thing needs you", unless the kind says nothing is needed | The reason. No further attempts |
| A fault in spooled's own code | "1 thing needs you", with "a fault in spooled" | The full fault in the server's log, linked from the action |
| The worker itself stops | Workers are started again. After three stops in ten minutes, "actions are not running" on the Now screen | Every action, still waiting |
| The queue and spooled's records disagree | Nothing | At every start, a waiting action with no place in the queue is queued again |

No failure is only written to the log. Every failure is an attempt on a record, or a line on the Now screen.

## Alternatives

- **Only a log.** Shows what happened and runs nothing. The alert and the grams would still live in memory.
- **Keep the ten attempts in memory.** Works until a restart, and every merge is a restart.
- **A message broker such as Redis or RabbitMQ.** A second service to run and watch. It cannot save its message together with spooled's record, so the two could disagree.
- **Effect's workflows.** They remember each step of a long procedure. spooled's procedures are one or two steps. The queue is enough, and workflows can be added when something needs them.
- **Rebuild every record from the events.** The records would be derived from history. It makes each change of a record's meaning a migration of the past. The tables stay the truth, and events explain them.
- **An automation editor, where the owner draws "when this, then that".** One owner and one shop do not need it, and it would let an event reach the printer.
- **Printer commands in the same queue, with one attempt.** One mistake in a setting would make Bambuddy's old Stop possible here. A separate path makes it impossible.

## Consequences

- Features stop inventing their own retry. Each states its six answers and uses this.
- Delivery is "at least once", so the harmless repeat is a duty of every queued kind, and it needs a test for each.
- spooled gains a table that grows. Raw printer reports are never events, because several arrive each second. Only changes are saved.
- A printer that flickers between two states could produce many events. The tracker decides what is a change, as today.
- The unstable part of Effect can change in an update. The boundary limits the repair to one place.
- Built before the features that use it, it costs time up front. Its first user is [save a print when it starts](save-print-at-start.md).

## Not in this feature

- Which alerts exist and how they reach the phone: [phone alerts](../eyes/phone-alerts.md).
- How a command is sent and judged: [sending commands to the printer](../control/printer-commands.md).
- What a running print's record holds: [save a print when it starts](save-print-at-start.md).
- Events from the web app, such as an order entered. They are added when an action needs one.

## How we know it works

- Send the same end report ten times: one event, one set of actions.
- Stop the server by force during an action: it runs again after the lock expires, and the records are the same as after one run.
- Stop the server by force between the event and its actions: both are there or neither is.
- Run every queued kind twice: the records are the same as after one run.
- Make an action fail every time: it gives up after its stated attempts and appears on the Now screen. Try again works after the cause is gone.
- Run two servers on one database with the same reports: no event and no action happens twice.
- Start a video and then an alert: the alert does not wait.
- Cut the connection during a Stop command and reconnect: no command is sent, by any path.
- Start an older server on a newer database: unknown kinds are shown, and nothing is lost.
- On the real X2D: restart the server in the middle of a small print, and the history has no gap and no repeat.

## Open

- Does an item queued inside a database save really disappear when that save fails? Effect's source suggests it. Nobody has run it. The builder tests this first, and if it fails, the check at start-up becomes the way actions enter the queue.
- Does a Dokploy deploy run two servers for a moment? It depends on settings outside the repository. The builder checks.
- May assistants tap Try again and Skip? The proposal is no, they may only read. The owner decides.
- How long are events kept? The proposal is as long as their print, and finished actions for 30 days. The owner decides.
- Should "1 thing needs you" also send an alert? The proposal is no. The owner decides.

## Sources

- Bambuddy: CHANGELOG.md (issue 3454 on commands sent again after a reconnect), backend/app/services/hms_notified.py (alerts remembered across restarts)
- spooled: apps/api/src/application/use-case/follow-printer.ts, settle-prints.ts, report-of-print.ts, record-print-job.ts, start-queued-plate.ts, apps/api/src/domain/services/print-tracker.ts, apps/api/src/domain/repositories/transactor.ts, apps/api/src/presentation/printer/server.ts, Dockerfile
- Effect 4.1.7, as installed: src/persistence/PersistedQueue.ts
