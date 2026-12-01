# A spool's grams as a list of changes

A spool in spooled holds one number, the grams left. A purchase sets the number, a print lowers it, and an adjustment replaces it. Nothing keeps the earlier numbers or the reason for a change.

On 2026-12-01 the black ELEGOO spool still said 1000 g after a finished print, and the number itself could not show which prints were missing. With this feature, each spool keeps a list like a bank account: bought, printed, flushed, weighed. An example with made-up numbers: bought 1000 g, hook-coupon took 17.27 g, the start flush took 0.5 g, and a weighing found 980 g. The list shows that the weighing was 2.23 g lower than expected.

Today a print's use is kept on the print, and the same amount is taken off the spool's number. An adjustment leaves no trace. Stock already works as a list of movements that are never edited.

**Status.** proposed, not built. The owner agreed to file it · **Owns.** which changes a spool's list holds, and how the grams left follow from the list · **Needs.** nothing · **Size.** medium

## Decision

Proposal: the grams left are worked out from the list and never written by hand.

| Change | Grams | Comes from |
|---|---|---|
| Bought | Plus the net grams | The purchase |
| Printed | Minus the print's use | A finished or stopped print |
| Start flush | Minus a set amount | Every print start on that spool |
| Colour change | Minus a set amount, if the sliced file leaves it out | The sliced file |
| Weighed | Sets what is left | The owner's scale |
| Corrected | Plus or minus | A changed print, or the owner with a reason |

- Each change keeps its grams, when it happened, when it was saved, its reason, its print if there is one, and who wrote it. An estimate is marked.
- A saved change is never edited or deleted. A mistake gets a new change that points at the old one.
- One print has one "printed" change for each spool. Saving the same print again changes nothing.
- **A weighing is a fresh start.** The grams left are the last weighing plus every change that happened after it. A print that ended before the weighing and is saved later stays in the list and does not lower the number, because the scale already saw it.
- A weighing shows its difference from the expected grams. The difference mixes flushed filament, the slicer's error and the scale's error, so spooled does not call all of it flushing.
- Marking a spool empty is a weighing of 0 g.

Proposal: the start flush is off until the owner has measured it. spooled never invents an amount.

## Behaviour

1. The owner opens a spool. The grams left stand at the top, with "estimated" when a change since the last weighing is an estimate.
2. Below is the list, newest first: date, what happened, grams, grams left. A tap on a print opens it.
3. The owner taps "Weigh", puts the spool on a scale and enters the reading. spooled takes off the weight of the empty reel and shows the filament left and the difference before saving.
4. The owner taps "Correct" for anything else, and gives the grams and a reason.
5. An assistant adjusts a spool through the same two changes, and the list names the assistant.

## Edge cases

| Situation | What happens |
|---|---|
| A print is saved twice | The second save finds its change and adds nothing |
| A print ended before a weighing and is saved after it | Listed at its own time. The grams left stay as weighed |
| The spool is weighed while it is printing | Refused when the running print is known. Otherwise the owner is asked to weigh after the print |
| A print with an unknown end time is saved after a weighing | Flagged for review, and the owner says whether the print came first |
| The changes add up to less than 0 g | The list keeps the true amounts, the spool shows 0 g, and "weigh this spool" appears. The print is still saved |
| A print before the last weighing is corrected | The print and its cost change. The grams left do not |
| A weighing was entered wrong | A new weighing replaces it as the fresh start. Both stay in the list |
| A weighing is more than the spool held when full | Asked again. The owner can save it, because a spool can hold more than its label |
| The empty reel's weight is not known | The owner enters the filament's grams without the reel, as today |
| A print is stopped before the flush | No start flush, when spooled knows how far the print got. Otherwise the flush is counted |
| Two people change one spool together | Both changes are kept. The grams left follow from the list, so neither is lost |
| A spool loaded into a slot without printing | Filament flushed by loading is not seen. The next weighing takes care of it |
| A spool is deleted | Not offered when the list has a print |
| Spools that exist before this feature | The list starts with the purchase and the recorded prints, and one correction called "before this list" makes the sum equal the number shown today |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The print or its changes cannot be saved | As today for a print | Neither, because the two are saved together |
| A weighing cannot be saved | "Not saved" | The entered number on the screen |
| A correction has no reason | A plain message | The entered grams |

## Alternatives

- **Keep the number and add a log beside it.** The number and the log could disagree, and the log could not be trusted.
- **Keep both the number and the list.** Faster to read, and two facts to keep equal. A spool has few changes, so adding them up is cheap.
- **Work out the grams from the prints alone.** Weighings, flushing and corrections have no place.
- **Edit an old change.** Hides what happened. A new change keeps both.
- **Rebuild everything in spooled from events.** Refused in [events and actions](../records/events-and-actions.md). This list is one table for one number, as stock has.

## Consequences

- "Why does this spool say 1000 g" is answered on the spool's page.
- Correcting a print adds a change instead of rewriting a number. The switch about the spool's weight in [correct a print](../records/editable-print-results.md) is no longer needed, because the time of the weighing decides. The floor and the limit on giving grams back in that spec also have to follow this list.
- Purchase, print and adjustment all write to the list, so the adjust control and the tool for assistants change.
- The first version moves every existing spool into a list. The move must leave every shown number as it was.
- [When to buy more filament](reorder-forecast.md) can read real use, with flushing.

## Not in this feature

- Grams when the printer's file cannot be read: issue 85.
- Grams of a stopped print: [grams by layer](../records/grams-by-layer.md).
- Two spools in one print: [spool per layer](../records/spool-per-layer.md).
- Reading a scale by cable or wireless.
- Working out the flush amount from weighings.

## How we know it works

- Buy, print, flush and weigh: the grams left match a sum done by hand.
- Save one print twice: one change.
- Weigh, then save a print that ended before the weighing: the grams left stay.
- Weigh, then save a print that ended after it: the grams left fall.
- Use more than is left: the spool shows 0 g, and the list keeps the amounts.
- Move today's spools: every number is the same before and after.
- On the real X2D: weigh a spool before and after a one-colour print, and compare with the sliced file. The difference holds the start flush. Nobody has done this.

## Open

- Is the start flush one amount, or one for each filament? The owner measures.
- Does flushed filament count in a print's cost, or only on the spool? The owner decides.
- Does the sliced file's total hold the flush and tower of colour changes? Not checked. In the hook-coupon slice, the part and support moves add up to the whole total, so its start flush is not in it. The builder checks a plate with two filaments.
- Where is the weight of the empty reel kept? Proposal: on the filament, because one product line uses one reel. The owner weighs an empty one.

## Sources

- Bambuddy: not read for this spec
- spooled: apps/api/src/application/use-case/record-spool-purchase.ts, apps/api/src/application/use-case/record-print-job.ts, apps/api/src/application/use-case/adjust-spool.ts, apps/api/src/domain/models/spool.ts, apps/api/src/infrastructure/db/schema.ts, docs/data-model.md
