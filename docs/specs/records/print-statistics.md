# Print statistics

A print business needs to know three things about its printer. How often a run succeeds, how much filament and money failed runs burned, and where the filament money goes. Bambuddy answers these on a statistics page built from its log of print events: success rate, failures by reason, a calendar, trends, energy, the most expensive prints, and use by supplier.

With this feature, spooled gets one page for the phone that answers the same questions for a chosen range of days. Example: in November the printer ran 31 times, 27 succeeded, and the 4 failed runs burned 96 grams, about 230 yen. Two of the four failed on the same filament.

spooled already holds every number needed: each recorded print has an outcome, minutes, the grams taken from each spool and the spool's price. Today these numbers appear only in pieces: the year report, the own-prints report, the cost of a design, and the cost of a product. Nothing shows success rate, waste, a calendar or a trend.

**Status.** built in part, see [As built](#as-built) · **Owns.** which statistics exist, how each is counted, and the range of days · **Needs.** nothing, richer with the printer connection · **Size.** medium

## Decision

Proposal: the Prints screen from [print history](print-history.md) gets a range of days (this month by default, with last month, this year and a free range) and these cards, each a plain list a phone can show.

- **Runs and success rate.** Completed runs divided by completed plus failed. Cancelled runs are counted and shown apart, and stay out of the rate. This is Bambuddy's rule, which it adopted because stopping a job on purpose says nothing about the printer.
- **Waste.** Grams and yen of failed and cancelled runs, with the share of all filament used. Broken down by failure reason once [failure reasons](failure-reasons.md) records them.
- **Calendar.** A month grid, each day marked by how many runs ended on it and in what mix of outcomes. Tapping a day lists its runs.
- **Trends.** Grams and yen per week, and the failure rate per week, over the range.
- **Use by supplier.** Grams and yen per shop the spools were bought from, taken from the shop written on each spool.
- **Most expensive prints.** The five runs with the highest total cost, filament plus electricity.
- **Energy.** An estimate, stated as one: run minutes times the watts and the price per kilowatt hour in spooled's settings. No smart plug exists, so nothing is measured.

Days are Japan days. A purpose filter (stock, personal, test, gift) narrows every card, and all purposes show by default, because waste on a personal print is still waste.

## Behaviour

1. The owner opens Prints on the phone and sees the current month.
2. Cards stack from top to bottom in the order above. Each card says how many runs it counts.
3. Changing the range reloads every card at once.
4. Tapping a run anywhere opens its page from [print history](print-history.md).

The assistants read the same numbers through one tool, so a question like "how much did failures cost last month" has one answer in both places.

## As built

The [data model](../../data-model-phase-2.md#q-print-statistics) holds the rules. The Prints screen links to `/prints/stats`, and the assistants read the same figures with `GetPrintStatistics`.

- The range is all time or one calendar year in Japan, chosen with buttons. A free range, last month and this month are not built.
- The page lists the stock prints, then the prints kept apart (flagged for review, test, personal, gift), then months, designs and filaments. A review flag or a purpose other than stock keeps a print out of the stock figures, which differs from the proposal that shows all purposes together. The owner decides whether the default should change.
- Each group shows runs, completed, failed, cancelled, the success rate, grams and hours, and says how many runs lack grams or minutes.
- Not built: waste in yen, the calendar, trends by week, use by supplier, the most expensive prints, energy, the purpose filter and a tap on a run. No money is shown, so no new money rule exists.

## Edge cases

| Situation | What happens |
|---|---|
| A run has no recorded grams, such as a print started from Studio, whose file spooled cannot read | Its minutes count and its grams do not. The page says how many runs lack grams, and its filament totals are stated as at least the sum shown |
| A failed run reported with no progress | The printer connection records no grams for it, so it adds to waste only by its minutes. The page counts it among the runs without grams |
| A run that failed before its first layer | Counts as a failed run and adds no grams. Bambuddy had to fix a spool being charged in full for such a run |
| A run with no end time, because the connection dropped | Counts in the range of its start day, with no minutes. It adds no energy |
| A run that crosses midnight | Counted on the day it started, in the range and in the calendar. spooled's ranges already use the start. Bambuddy uses the end of the run |
| A spool's price was corrected | Every cost on the page uses the current price. See [cost follows price](cost-follows-price.md) |
| A run's purpose is changed | The page uses the purpose at the time the page loads |
| The range holds no runs | Each card says there are none. No rate is shown, never 0 percent |
| The range holds only cancelled runs | The rate is not shown, and the cancelled count is |
| Printer settings for watts or price are the defaults | The energy card says the values are the defaults |
| Two phones view the page | Both read the same numbers. Nothing is stored by viewing |
| A very long range | Weekly trends keep the chart readable. Daily grain applies only under about two months |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The server cannot read the prints | The page failed to load, try again | Nothing is written by this page |
| A card's numbers cannot be worked out | That card says so and the others still show | Nothing |

## Alternatives

- **A statistics table that the server fills as each print ends.** Fast, but it goes stale when a price or a purpose changes. spooled works costs out when read, and this keeps the same rule.
- **Only a tool for the assistants.** Cheap, but the owner reads on a phone and wants to look.
- **Measure energy with a smart plug.** Real numbers, but a purchase and a connection nobody asked for.
- **Count cancelled runs as failures.** Makes the rate look worse when the owner stops a job on purpose.

## Consequences

- The numbers are only as good as the records. A Studio print's missing grams show up here as a visible gap.
- The page reads every print of a range each time. For one owner this is small.
- Failure reasons from [failure reasons](failure-reasons.md) make the waste card useful. Without them it shows only totals.

## Not in this feature

- Margins per listing and the yearly tax report, which exist elsewhere.
- Print time accuracy against the slicer's estimate. Bambuddy shows it; nobody here asked.
- Grams measured per layer: [grams by layer](grams-by-layer.md).
- Filament stock and when to reorder: [reorder forecast](../spools/reorder-forecast.md).
- Exports to CSV or Excel.

## How we know it works

- A set of recorded prints with known outcomes gives the rate worked out by hand.
- Waste equals the cost of the failed and cancelled runs listed in the range.
- A spool price change moves the cost totals by the expected amount.
- A run on the last night of a month lands in the correct month.
- On the real printer: after a real failed print, the waste card and the calendar both show it.

## Open

- Does the owner want cancelled runs inside the rate? The owner decides. The proposal leaves them out.
- Should the default purpose filter show only stock prints? The owner decides.
- Does the default of 150 watts describe the X2D? Not measured. The owner may measure it with a plug later.

## Sources

- Bambuddy: backend/app/api/routes/archives.py (statistics, per-print listing), backend/app/services/failure_analysis.py, backend/app/services/print_log.py, frontend/src/components/SupplierStats.tsx, frontend/src/components/PrintCalendar.tsx, CHANGELOG.md (failure rate #1390, first-layer charge #3511, time zones, energy #1432)
- spooled: docs/data-model-phase-2.md (parts B, H, J), apps/api/src/domain/services/job-cost.ts, apps/api/src/domain/services/own-prints.ts, apps/api/src/domain/services/year-report.ts, apps/api/src/domain/services/attribute-print.ts, apps/web/src/features/money
