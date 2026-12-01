# Print history

A shop needs to look back at what its printer made. Which run failed last week, which spool the hook coupon used, and whether anything is still missing from a record.

With this feature, spooled gets a Prints screen with every run, newest first, and a page for each run. Example: on 2026-12-01 the X2D printed a Benchy, a size test, the hook coupon four times and a bed scraper. The owner opens Prints, sees all seven, and taps the failed hook coupon to see when it stopped and what was fitted.

Today past runs show only in the Prints panel of one design's page. The Benchy, the size test and the bed scraper belong to no design, so they show nowhere in the app. The assistants can already read every run.

**Status.** the owner agreed to the two screens on 2026-12-01, both built, not tried on the owner's phone · **Owns.** the list of runs and the page of one run · **Needs.** nothing · **Size.** small

## Decision

Decided by the owner: a list of every run with the running print on top, filters by result, design and missing details, and a page for each run.

Proposal for the rest:

- **Prints is a screen of its own**, in the navigation after Day strip.
- **A run's page has its own address**, so an alert, a design's page or the statistics can open it directly.
- **Both screens only read.** spooled's server already serves the list and the single run with costs, so nothing on the server changes.
- **This is the base that other features add to.** The totals and the calendar from [print statistics](print-statistics.md) go on the Prints screen. Corrections, photos, the outcome question and the event history go on the run's page.

## Behaviour

1. The owner opens Prints on the phone. A running print stands on top with its name, progress and time left, and a tap opens Now.
2. Runs follow under the day they started on, newest first. Days are Japan days.
3. A row shows the start time, the name, the result, how long the run took and the grams. A failed run is red. A run that needs details has a mark.
4. Three filters stand above the list: result, design (with a choice for no design) and needs details. The needs details filter shows how many runs it holds. The filters are part of the address, so going back from a run keeps them.
5. The list shows 30 runs, and a button shows 30 more.
6. A tap opens the run's page, which shows in this order:
   - the name, the result, the purpose and, for a failed run, the reason
   - what is missing from the record, when the run needs details
   - the start, the end and the minutes
   - each spool with its colour, name and grams
   - the finished items
   - the filament, electricity and total cost
   - the left nozzle, the right nozzle and the build plate
   - the notes, and whether the printer reported the run or a person recorded it
7. The design's name on a run opens the design. A row in the Prints panel of a design opens the run.

## Edge cases

| Situation | What happens |
|---|---|
| A run has no recorded grams | The grams read "Not recorded". The filament cost and the total cost read "Unknown", never 0 yen |
| A run belongs to no design | It shows under the name the printer reported. The design filter finds it under no design |
| A run has no name | It reads "No plate recorded", as on a design's page today |
| A run has no minutes, because the connection dropped | The minutes read as a dash, and the page says the total counts the filament alone |
| A run has no end time | The end reads "Not known" |
| A run took less than a minute | It reads "under 1 minute" |
| A run crosses midnight | It stands under the day it started on |
| A run used several spools | The row shows the sum, and the page shows each spool |
| A run has a review note and needs no details any more | The note shows among the notes, without the mark |
| A nozzle, build plate or filament of a run is retired | Its name still shows |
| A print is running | It is not in the list until it ends. Once [a print is saved when it starts](save-print-at-start.md), it has a page from its start |
| The printer cannot be reached | The running row is absent, and the runs show as usual |
| No run was ever recorded, or no run passes the filters | The screen says which of the two it is |
| A run ends while the list is open | It appears the next time the list is read, which happens when the app comes back to the front |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The list cannot be read | The list failed to load, with a button to try again | The filters |
| The address names a run that does not exist | "No such print", with a link to the list | Nothing |
| The printer's status cannot be read | Nothing, the running row is absent | The list still shows |

## Alternatives

- **Only the statistics page.** Totals do not answer "what happened on this run", and they need more decisions first.
- **The runs on the Now screen.** Now is for what to do next, and it is already long on a phone.
- **Only the panel on each design.** Runs of no design stay hidden.
- **Reading one page of runs at a time from the server.** One printer makes few runs a day, so one read stays small for years.

## Consequences

- Every gap in a record becomes visible. All six runs the printer reported on 2026-12-01 lack grams, which [issue 85](https://github.com/milkyskies/spooled/issues/85) covers for prints to come.
- A run stays marked until it can be corrected. [Correct a print after it is recorded](editable-print-results.md) owns that.
- The navigation gets a ninth tab.

## Not in this feature

- Changing, adding or deleting a run: [correct a print after it is recorded](editable-print-results.md).
- Totals, rates and the calendar: [print statistics](print-statistics.md).
- Photos: [print photos](print-photos.md).
- Asking how a print turned out: [outcome question](outcome-question.md).
- What happened during and after a run: [events and actions](events-and-actions.md).
- Printing a run again: [start print](../control/start-print.md).

## How we know it works

- The seven runs of 2026-12-01 all show, the Benchy, the size test and the bed scraper among them.
- The failed filter shows the one failed hook coupon.
- The no design filter shows exactly the Benchy, the size test and the bed scraper.
- The bed scraper's cost reads "Unknown", and the Benchy's cost shows 21 yen.
- Opening a run and going back keeps the filters and the place in the list.
- On the owner's Android phone: the list and a run's page fit the width, and a run the real printer finishes appears. Not done.

## Open

Nothing.

## Sources

- spooled: apps/api/src/application/use-case/list-print-jobs.ts, apps/api/src/application/use-case/get-print-job.ts, apps/api/src/domain/models/print-job.ts, apps/web/src/features/designs/components/print-history.tsx, apps/web/src/features/shared/components/app-nav.tsx, the recorded runs of 2026-12-01
