# Correct a print after it is recorded

A print record is only as good as what the printer and the sliced file reported. The owner knows better afterward. The spool was weighed and the print used 41 grams, not the 38 the plate said. The print was marked failed, but the owner got four good hooks out of five. The wrong spool was in slot 3.

With this feature, the owner can correct a recorded print: grams per spool, which spool, times, notes, reason, result and purpose. The spool weights, the stock and the cost follow the correction, in rules that are written down below.

Today the server accepts every correction below and keeps a history of each one. The print's page in the app makes the corrections and shows the history. The assistants can change every field the app can, through the same tool. No print can be deleted. Costs are never stored, so they follow whatever the print says.

## As built

- A print on two spools is split by the owner in the app: the owner adds a spool and types the grams of each, and the page shows the total beside the grams the print had. Every spool is charged once, through the same correction that changes one spool, so a split, a move back, a changed amount, a removed spool and a weighing in between never charge a gram twice. An assistant splits the same way, by sending the grams of each spool in `filaments`.
- The items of a product made from several plates move once, on the run that completed the set, by the rules of the stock correction. The order is the order the runs were recorded. A change of purpose counts the sets again too.

**Status.** built · **Owns.** which fields of a print can change, and what a change does to spools, stock, cost and queue · **Needs.** nothing · **Size.** medium

## Decision

Proposal: make these fields editable after the fact:

- grams per spool: change an amount, add a spool, remove a spool, move grams from one spool to another
- minutes, start time and end time
- notes and the failure reason
- the result (success, failed, cancelled) and the purpose
- the nozzles and build plate
- the needs-review mark, which the owner can only clear, while the review note stays

Proposals, built this way and not confirmed by the owner:

- A print cannot be deleted.
- The owner's app can change every field above. The assistants (Claude, Moss and Muse) can change every field above through `UpdatePrintJob`, which takes the same fields as `PATCH /api/print-jobs/:id`: grams and spools, `changeSpoolWeights`, the times, the minutes, the result and `needsReview: false`. The owner decided on 2026-12-02 that the limit only made the owner do chores. Every safety of the app holds for an assistant too: `seenUpdatedAt` refuses a print that changed since it was read, each spool is charged once, a set's result stays locked, and items already sold are not taken back. Each such write is kept in the agent-write log under the key's name.
- The switch for the spool weight is on for every edit and never remembers its last position.
- Changed times do not change the minutes. A print marked successful keeps its failure reason until somebody clears it.

What each change does:

- **Grams.** A spool's weight moves by the difference. If the print said 38 grams and the owner corrects it to 41, the spool loses 3 more grams. spooled remembers what each print really took from each spool, so changing grams and changing them back lands on the same weight, also after the weight stopped at 0 or at full. If the owner weighed the spool after the print, a switch on the edit ("also change the spool weight") can be turned off so the same grams are not counted twice. The switch is on by default, because that is what a correction means in most cases.
- **A spool's status.** An edit never changes whether a spool is sealed, open or empty. Only a real use does that.
- **The floor.** A spool cannot go below 0 grams. When a correction would take it lower, the weight stops at 0 and the screen says so.
- **Cost.** Recomputed every time it is read, so nothing is stored or fixed. The unit cost of a product that used this print follows.
- **Stock.** Movements are never edited. A change of result or purpose adds a correction movement, as the purpose edit does today.
- **Queue.** The entry is not touched. A notice says "this print finished or failed the queue entry, and the edit does not undo it". The owner changes the queue entry by hand.

Bambuddy's archive edit changes grams and cost on the archive and its log entry and never touches spool weights. Repricing is a separate step there. This proposal moves the spool weight on purpose, because spooled keeps the weight of each spool as a real record.

## Behaviour

1. The owner opens a print and taps "edit".
2. The screen shows each field with its current value. Spools show as rows with their grams.
3. The owner changes a number or picks another spool, and sees the effect before saving: "spool 12 loses 3 g more".
4. The owner saves. The print, the spool weights and the stock change together or not at all.
5. The print shows a short history line: when, what, old value, new value.

## Edge cases

| Situation | What happens |
|---|---|
| Two phones edit one print | Each save sends only the fields that changed. A save made after somebody else changed the print is refused with "this print changed, reload", whichever fields the save changes |
| An assistant (Claude, Moss or Muse) edits at the same time as the owner | The same rule. The history names who changed what |
| The edit moves grams to a spool that is already empty | The spool's weight is floored at 0 and the screen warns |
| The edit removes a spool that was charged | The spool gets back what the print really took, up to its full weight, or up to the heavier weight the print found it at |
| The print recorded more grams than the spool had | The print really took only what was there. A later correction counts from that amount |
| The owner corrects grams that the printer connection estimated | The print stops calling its grams an estimate, and the history says so. The review note stays |
| The spool is weighed, or its grams are set by hand, after a print | The new weight counts as measured. A later correction of any earlier print moves it by the difference only |
| Another print is recorded or corrected after a weight stopped at 0 or at full | The grams held back stay with their print. Its next correction that moves the weight includes them, so the spool can move by more or less than the change. Changing grams and back still lands on the same weight |
| A spool was weighed after the print and the owner turns the switch off | The print changes and the spool weight does not |
| The result changes from failed to success | A print that was successful before gets its finished items back. A print that was never successful gets the items its plate lists. Stock gets the missing movement, and the history says why |
| A print becomes successful and names no plate that spooled knows | The result changes, stock does not, and the owner is told that no finished items are known |
| The result changes from success to failed | The stock movement of that print is reversed with a correction movement. Spools and cost are not changed |
| The result changes between success and not success on a run of a product made from several plates | The items of the product follow the complete sets over all its runs, counted in the order the runs were recorded. The run that completes a set holds the item, so the items can move to or from another run, and that run gets its own history row and the notice `ItemsMoved`. The change is refused when an item is already sold, or when the run was recorded before the product had all its plates (the products are named) |
| The purpose changes on a run of a product made from several plates | The run counts in or out of the stock count of its set, so the items are counted again over the runs for stock, as for a result change. A part moved to a test takes the item away, and moving it back brings it back |
| The purpose or the result changes after sales used the stock | The change is refused when it would take stock below zero. The owner is told how many are missing |
| A print is still running | Only notes can be edited. The record is not finished yet ([save a print when it starts](save-print-at-start.md)) |
| The printer repeats its end report after an edit | The edit stays. A repeated report never overwrites a field the owner changed |
| The edited time puts the end before the start | Refused with a plain message. An old print whose stored times are already wrong can still have its other fields corrected |
| A save changes nothing | Nothing is saved and the history gets no line |
| The spool in a print was deleted | The edit keeps the grams on the print and skips the weight, with a notice |
| An old print has free-text reasons | They stay as written. The list of reasons from [failure reasons](failure-reasons.md) is offered for new edits |
| The print has an answer from [the outcome question](outcome-question.md) | Editing the result clears the question and keeps the edit. The edit is newer |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The save fails halfway | "Not saved" | Nothing changes, because the print, spools and stock are saved in one step |
| A stale value | "This print changed since you opened it" | The newer values, shown beside the owner's |
| A refused stock correction | The number of missing items | The print as it was |
| A run recorded before its product had all its plates changes its result | "Nothing was saved. This print was recorded before the product had all its plates", naming the products | The print as it was |

## Alternatives

- **Edit the print only and leave spool weights alone.** Simple, and what Bambuddy does, but the weight of a spool would stay wrong until the owner corrects it in a second place.
- **Allow no edits and record a new print instead.** Doubles the print count and breaks queue and stock.
- **Replace stock history on an edit.** Hides what happened. Movements stay append-only.

## Consequences

- Corrections become safe, so the owner can trust the numbers.
- Each edit needs a history line, which is new storage.
- Reports that sum grams must read the corrected values, which they already do.

## Not in this feature

- Deleting a print. Open below.
- Changing a price: [cost follows price](cost-follows-price.md).
- Estimating grams of a failed print: [grams by layer](grams-by-layer.md).

## How we know it works

- Change 38 g to 41 g with the switch on: the spool is 3 g lighter and the print reads 41 g.
- The same with the switch off: the spool is unchanged.
- Change a result twice in a row: stock ends where it started.
- Change grams and change them back, at 0 g and at full too: the spool ends where it started.
- Edit the same print on two phones: the second save is refused.
- Send the printer's end report again: the edit survives.

## Open

- Does the owner confirm the proposals under Decision? The owner decides.

## Sources

- Bambuddy: backend/app/api/routes/archives.py (the edit route), backend/app/api/routes/print_log.py, backend/app/services/usage_repricing.py, backend/app/schemas/print_log.py
- spooled: apps/api/src/application/use-case/update-print-job.ts, apps/api/src/application/use-case/adjust-spool.ts, apps/api/src/domain/services/print-correction.ts, apps/api/src/domain/services/spool-charge.ts, apps/api/src/domain/services/print-job-stock.ts, apps/api/src/domain/services/job-cost.ts, apps/api/src/application/use-case/advance-queue.ts, docs/data-model.md
