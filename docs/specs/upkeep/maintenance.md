# Maintenance reminders by print hours

A printer wears with use. The maker publishes upkeep for it: clean this, lubricate that, replace the other, each after a number of printing hours or days. A printer that does a lot of small sales prints can run past those points without anyone noticing.

With this feature, spooled counts print hours for the printer, for each nozzle and for each build plate, keeps a list of upkeep tasks, and shows which ones are due. Marking a task done writes a log entry with the hours at that moment. Example: a task "Clean the right nozzle" with the maker's interval, 12 hours left, turns to "Due" after the next long print, and the owner taps Done and adds "cold pull, Elegoo PETG".

Bambuddy has this as its Maintenance page. Its task intervals are mostly its own choices, such as 100 hours for cleaning a nozzle or 200 for belt tension. Only the air filter of one other printer comes from Bambu's guide, and Bambuddy's file says so. Those intervals are not copied here.

Today spooled keeps no upkeep. It stores each print's minutes, so hours can be counted, and it records which nozzles and build plate were fitted for a run.

**Status.** built in part, see [As built](#as-built) · **Owns.** upkeep tasks, how hours are counted for them, and the log of what was done · **Needs.** nothing, and the printer connection for prints seen live · **Size.** medium

## Decision

Proposal: a task is a reminder with a name, a note, the thing it belongs to, and an interval in print hours or in days. spooled ships no tasks and no intervals. Every interval is entered with its source, as filament limits are: the maker, another source, or the owner's own approval.

Bambu's X2D upkeep page could not be read automatically (its wiki refuses automated reading, as the printer notes say, and a fetch on 2026-12-01 was refused). So no X2D interval is known here. Not checked. Someone reads the page in a browser, and the intervals and their source are entered once. Until then a task without an interval is just a reminder with a "last done" date, and it never shows "due".

A task belongs to the printer, to one owned nozzle, or to one build plate. Hours are counted from recorded runs: for the printer, every run; for a nozzle or a build plate, every run that had it fitted at the start.

## Behaviour

1. The Tools page lists upkeep: each task with its owner, the interval, hours since last done, and the state "ok", "due" or "no interval".
2. A task shows "Due" once hours since last done reach the interval. There is no earlier warning here, because nobody has chosen a threshold.
3. Tapping Done asks for a comment, optional, then writes a log entry: task, thing, time, comment and the print hours at that moment. The task's hours restart at zero.
4. A task made for a nozzle or build plate follows that item. Retiring the item stops counting and keeps its log.
5. The owner can set a baseline for the printer, a number of hours already printed before spooled counted. It is added to the printer's total.
6. Any assistant can add tasks and mark them done with the same rules. The log records who did it.

## As built

The [data model](../../data-model-phase-2.md#r-upkeep) holds the rules. The Tools page has an Upkeep section, and the assistants have `GetUpkeep`, `CreateUpkeepTask` and `MarkUpkeepDone`.

- spooled ships no task and no interval. The page for the X2D could not be read, so every interval is entered with its source, and an interval without a source is refused. Bambu's own guidance is therefore not applied yet.
- Hours come from recorded run minutes. A nozzle counts the runs where it was fitted on either side, so a run on one nozzle also counts for the idle nozzle that was fitted. The owner decides whether that is right.
- Done asks for an optional comment on the web and requires one from an assistant. The owner can delete a log entry or a task. A deleted task keeps its log.
- The printer baseline is set in whole hours.
- The alert for a due task uses the [phone alerts](../eyes/phone-alerts.md) code. It is the event `upkeepDue`, off by default, and it comes only from a print the printer reported.
- Not built: intervals in days, the question "Done a minute ago. Record again?", an earlier warning than due, retiring tasks with a printer or a retired item, and showing hours on each nozzle and build plate row.

## Edge cases

| Situation | What happens |
|---|---|
| A run was never seen by spooled, such as while the server was down | Its hours are missing. The count is a lower bound. The printer's own total is not checked, so spooled cannot fill the gap |
| A run is recorded late, after the connection returns | Its hours are added when the run is stored |
| A run was paused for a night | The recorded minutes may include the pause, and the hours run ahead of the real wear. Bambuddy counts running time only, after its issue 1521. Whether spooled's recorded minutes include pauses is not checked |
| The printer was offline for hours mid-run | Bambuddy's issue about offline time counted as print time shows the risk. spooled counts a run's own minutes, not the gap, once the run is recorded |
| A run fails or is cancelled | Its minutes still count, because the machine moved |
| A run used both nozzles | Both nozzles' tasks count it. A run on one nozzle also counts for the idle nozzle that was fitted, which overstates it. Open |
| The fitted nozzle was unknown when the run started | The run counts for the printer only |
| A nozzle is swapped | The old nozzle keeps the hours it earned. The new one starts at zero |
| The owner marks a task done twice in a minute | Two phones or two taps. The second asks "Done a minute ago. Record again?" |
| A task is marked done by mistake | The owner can delete that log entry, and the task returns to its earlier "last done" time |
| An interval is changed | The state is recomputed. Past log entries keep the interval of that time |
| A task has an interval in days | Days are counted from the last done time, whatever the printer did |
| A task is deleted | Its log stays, with the task name as it was |
| An assistant marks a task done | It must say what was done. The comment is required for assistants |
| spooled restarts | Nothing is lost. Hours come from stored runs and nothing is kept in memory |
| A printer is replaced | The old printer's tasks are retired, and the new one starts fresh |
| A task's interval has no source | It is refused. A task without an interval has no source to give |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The log entry cannot be saved | "Could not save. The task is not marked done." | The old state |
| A run's minutes are missing | The run is skipped and the task card says one run had no minutes | The other runs |

## Alternatives

- **Ship Bambuddy's task list and intervals.** It would invent intervals, which the owner does not want.
- **Count printer running time live, like Bambuddy.** More exact for pauses, but it needs a counter that survives restarts and gaps. Recorded runs are already durable and the owner sees them elsewhere.
- **Use the printer's own hour counter.** Not checked whether the X2D reports one.
- **Make due tasks into spooled tasks.** One more list to keep in step. Open.

## Consequences

- The Tools page gains an upkeep section, and the nozzles and build plates there gain hours.
- A reminder is only as good as the intervals entered.
- Hours depend on runs being recorded.

## Not in this feature

- Phone alerts for a due task: [phone alerts](../eyes/phone-alerts.md).
- Spool and filament supplies, such as lubricant stock, which stay on the Tools page as supplies.
- Showing upkeep on the phone app: [phone app](phone-app.md).

## How we know it works

- A task with an interval turns due at exactly that many hours and not before.
- A task without an interval never turns due.
- A reset writes a log entry with the hours at that moment, and the log survives deleting the task.
- A nozzle swap splits the hours between the two nozzles.
- A restart changes no hours.

## Open

- What are Bambu's X2D tasks and intervals? Someone reads the maker's page, and the owner approves the list.
- Which counts the owner prefers: recorded run minutes, or the printer's running time seen live. The owner decides.
- Should a nozzle count hours only for runs that used it? Needs to know which nozzle printed.
- Should a due task also appear as a spooled task?

## Sources

- Bambuddy: backend/app/api/routes/maintenance.py, CHANGELOG entries for issues 1521, 3480, 3557 and the offline time fix
- spooled: docs/data-model.md (print jobs), docs/data-model-phase-2.md parts I and L, docs/frontend.md (Tools screen), docs/making/printer.md in the fab repository
