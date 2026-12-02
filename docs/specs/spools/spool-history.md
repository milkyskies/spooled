# A spool's grams as a list of changes

A spool in spooled holds one number, the grams left. A purchase sets the number, a print lowers it, a correction of a print moves it, and a weighing replaces it. The number keeps no earlier values and no reasons.

On 2026-12-01 the black ELEGOO spool still said 1000 g after a finished print, and the number itself could not show which prints were missing. With this feature, each spool keeps a list like a bank account: bought, printed, print corrected, weighed. An example with made-up numbers: bought 1000 g, hook-coupon took 17.27 g, a correction of hook-coupon gave back 0.27 g, and a weighing found 980 g. The list shows that the weighing was 3 g below the number before it.

Today much of the record exists in other places. Each print keeps what it really took from each spool, so a correction moves a spool by the difference only. A weighing settles those records, so later corrections of older prints move the weighed number by their change alone. Each correction of a print is saved with its spool weights, and each write by an assistant lands in the assistants' log. Only the spool's own number has no list.

**Status.** proposed, not built. The owner agreed to file it · **Owns.** which changes a spool's list holds, and how the grams left follow from the list · **Needs.** nothing · **Size.** medium

## Decision

Proposal: every change to a spool's grams is one row in the spool's list, and the grams left are the sum of the rows.

| Change | Grams | Comes from |
|---|---|---|
| Opening | The grams left on the day the list starts | Every spool that exists before this feature, once |
| Bought | Plus the net grams | A new purchase |
| Imported | Plus the grams left in the file | A spool added from a spool file |
| Printed | Minus what the print took | A print saved by hand, by an assistant or from the printer |
| Print corrected | Plus or minus the difference | A changed print, when the spool weights change with it |
| Weighed | The difference to the scale's reading | The owner's or an assistant's weighing |
| Adjusted | The difference to the number given | A number set without a scale |

- Each row keeps its grams, the grams left after it, when it happened, who wrote it, a reason when one was given, and its print when it has one.
- A row is never edited or deleted. A mistake gets a new row.
- A row holds what the spool really moved. A print that takes more than is left takes the spool to 0 g, and its row says what the spool lost. The print's own grams stay on the print and its record of what it took, as today.
- A print saved twice adds no second row, because the second save is refused today.
- A weighing and an adjustment are both a fresh start, as today: the records of earlier prints are settled, and a later correction of an older print moves the spool by its change alone.
- A purchase correction that changes the net grams leaves the grams left alone, as today, so it adds no row.
- The weighing shows its difference from the number before it. The difference mixes flushed filament, the slicer's error and the scale's error, so spooled does not call it flushing.

The stored number on the spool stays, and the same write that adds a row sets it to the sum of the rows. Every screen and every check that reads the number today keeps reading it.

## Behaviour

1. The owner opens a spool. The grams left stand at the top.
2. Below is the list, newest first: date, what happened, grams, grams left. A row with a print opens the print.
3. The owner taps "Weigh", enters the filament the scale shows without the reel, and saves. spooled shows the difference before saving.
4. An assistant weighs or adjusts a spool with the tool it has today, and the list names the assistant.

## Edge cases

| Situation | What happens |
|---|---|
| A print is saved twice | The second save is refused as today, and the list gets no second row |
| A print takes more than is left | The spool shows 0 g, and the row holds what the spool lost |
| A print is corrected with "also change the spool weight" off | No row, because the spool does not move |
| A print on a deleted spool is corrected | No row, because the spool is gone |
| A correction would raise a spool above full | The spool stops at full as today, and the row holds what it really gained |
| A weighing finds the same number | A row of 0 g, so the list shows the spool was weighed |
| A weighing was entered wrong | A new weighing replaces it. Both stay in the list |
| The empty reel's weight is not known | The owner enters the filament's grams without the reel, as today |
| Two people change one spool together | The spool's row is locked, so one change follows the other and both are listed |
| A spool is loaded without printing | Filament flushed by loading is not seen. The next weighing takes care of it |
| Spools that exist before this feature | One opening row each, equal to the grams they show, so no number moves |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| A print or its rows cannot be saved | As today for a print | Neither, because the two are saved together |
| A weighing cannot be saved | "Not saved. Try again." | The entered number on the screen |

## Alternatives

- **Work out the grams from the list on every read.** The truest form, and every query that reads a spool's grams would change at once. Keeping the number as the sum, written in the same step as the row, gives the same answer without touching the readers.
- **Keep the number and a log that may disagree.** The log could not be trusted.
- **Keep the print's full grams in the row, so the sum can go below 0 g.** Then the sum would no longer equal the number every screen shows, and the existing spools would move.
- **Rebuild everything in spooled from events.** Refused in [events and actions](../records/events-and-actions.md). This list is one table for one number, as stock has.

## Consequences

- "Why does this spool say 1000 g" is answered on the spool's page.
- Every path that changes a spool's grams has to write a row. The spools' store refuses a change of grams without one, so a new path cannot forget it.
- [When to buy more filament](reorder-forecast.md) can later read real use from the list.
- The start flush, a colour change's purge and the weight of an empty reel can each become a row of their own later, without changing the list.

## Not in this feature

- A start flush or a colour-change purge as rows of their own. No amount has been measured, and spooled never invents one.
- The weight of the empty reel. The owner weighs without it, as today.
- Marking a spool empty as a weighing of 0 g. Marking it empty leaves its grams, as today.
- Refusing a weighing while the spool prints.
- Grams when the printer's file cannot be read: issue 85.
- Grams of a stopped print: [grams by layer](../records/grams-by-layer.md).
- Two spools in one print: [spool per layer](../records/spool-per-layer.md).
- Reading a scale by cable or wireless.

## How we know it works

- Buy, print, correct and weigh: each writes one row, and the rows add up to the number shown.
- Save one print twice: one row.
- Move today's spools: every number is the same before and after.
- On the real X2D: weigh a spool before and after a one-colour print, and compare with the sliced file. The difference holds the start flush. Nobody has done this.

## Choices to confirm

The owner was asleep when these were settled. Each is the choice easiest to undo.

- The stored number stays, as the sum of the rows. Dropping it later is one change, after every reader moves to the list.
- A row holds what the spool really moved, not the print's grams, so no existing number moves.
- The start flush is not counted until the owner has measured it. Flushed filament stays out of a print's cost.
- Whether a sliced file's total holds the flush and the purge tower of colour changes is not checked. Nothing depends on it until the flush is counted.
- The weight of an empty reel is not kept. A later field on the filament can hold it.
- A weighing and an adjustment differ only in their name in the list. The app's Weigh button writes a weighing, and an assistant chooses.

## Sources

- spooled: apps/api/src/application/use-case/record-spool-purchase.ts, record-print-job.ts, update-print-job.ts, adjust-spool.ts, correct-spool-purchase.ts, confirm-spool-import.ts, apps/api/src/domain/services/spool-charge.ts, apps/api/src/infrastructure/db/schema.ts, docs/specs/records/editable-print-results.md
