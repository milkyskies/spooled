# Ask how the print turned out

The printer says "finished". It does not know whether five hooks are good. Four may be fine and one may have a bad edge. The owner sells these, so the difference decides stock, cost and what gets reprinted.

With this feature, spooled asks the owner after a print ends: good, partly good or failed. The question can be answered in the app or from a phone alert. The answer corrects stock and cost, and the printer's own report stays on the record.

Today spooled trusts the printer. A finished print is a success, a failed or cancelled one is not, and stock is added when it finishes. There is no way to say "four of five".

**Status.** built in part (two answers), not tried on the real printer or phone · **Owns.** the question, its answers and what an answer changes · **Needs.** the printer connection, [phone alerts](../eyes/phone-alerts.md) for the alert route · **Size.** medium

## As built

- Two answers: good, or failed with an optional reason. Partly good is not built.
- The question is asked when a finished print is recorded from the printer, in the same transaction. A print recorded before this had none, and a print recorded by hand has none.
- The alert of a finished print links to `/prints/:id/answer?token=...`. The page records nothing until a tap. A failed print gets no link and is answered in the app, where the print's page shows the open question.
- The answer goes through the correction of a print. `good` sets `success`, `failed` sets `failed` and keeps a cancelled result. Stock and spool grams move by the rules of that correction only. A correction the rules refuse (stock already sold, a result that is locked) refuses the whole answer, so the question stays open and the page says why. The held correction in the Errors table is not built.
- The first answer stands. A token only gives the first answer. A replacement sends no token and names the answer it saw, and the API refuses it when the answer changed.
- The token is in the `print_question` table and in the alert, and in no read model, so assistants cannot answer. No MCP tool reads open questions yet. The REST API lists them at `GET /api/print-questions`, and the app shows no badge or list of them yet.
- A hand edit that changes the result closes the open question in the same transaction, answering `good` for `success` and `failed` for any other result. An edit of notes or anything else leaves it open.
- An answer carries `seenUpdatedAt`, the `updatedAt` of the print as the page showed it. A print that changed after that answers 409 `PrintJobChanged`, the page shows what changed, and the question stays open.
- Not built: partly good, the queue going back to waiting, the "not checked" share, the alert for a stale question.

## Decision

Proposal: three answers.

- **Good.** Everything on the plate is as wanted.
- **Partly good.** The owner gives how many of each product are good.
- **Failed.** An optional reason from the list in [failure reasons](failure-reasons.md).

The print keeps what the printer reported. The answer is stored beside it. Everything that counts success or failure (stock, cost per unit, statistics, the queue) reads the answer when there is one, and the printer's result when not.

What an answer changes:

- Stock is added when the print finishes, as today. A "partly good" or "failed" answer adds correction movements so stock matches the good count.
- The unit cost follows from the existing rule: the print's cost divided by the good units.
- A queue entry that was marked done by the printer's success goes back to waiting for the missing units. The shortage is computed again at the next planning run.
- A print the printer called failed can be answered "good" too, for the case where the owner finished it by hand.
- A print that the printer reported as finished and nobody answered counts as good, and is shown as "not checked". Open below: whether this is the right default.

Asking:

- Ask after a print that finished well. A print that failed or was stopped gets no alert, because the owner already knows, but it can be answered later in the app.
- The alert carries a link with a one-use token. It is tied to one print, so a message about an earlier print cannot answer a reprint.
- Opening the link records nothing, because previews and prefetching in phone apps open links by themselves. Only a tap on an answer records it.
- The first answer from an alert wins. The owner can change the answer later in the app.

The alert channel, and how the owner reaches spooled away from home, belong to [phone alerts](../eyes/phone-alerts.md). Reaching spooled from outside the home is not checked.

## Behaviour

1. The hook-coupon print ends. spooled sends "Print finished. How did it turn out?".
2. The owner taps "Partly good" on the lock screen or in the app and enters 4 of 5.
3. The print shows "4 of 5 good". Stock gains 4, and the cost of each hook rises to match.
4. The queue entry stays open for one more hook.
5. A week later the owner changes the answer in the app. Stock and cost follow.

## Edge cases

| Situation | What happens |
|---|---|
| The link is opened by a preview | Nothing is recorded. The question stays open |
| The link is tapped twice | The second tap shows the first answer and changes nothing |
| An old link for an earlier print | Refused. The token belongs to one print |
| The reprint of the same plate starts | A new print and a new question. The old answer stays on the old print |
| Two phones answer differently | The first answer from an alert wins. In the app, a change is refused if the answer changed since the screen loaded |
| The owner answers in the app while the alert is still unread | The alert is stale. Its link then shows the app's answer |
| An assistant (Claude, Moss or Muse) wants to answer | It cannot see the part. It may read the open questions, and it may not answer |
| The owner never answers | The print counts as good, shown "not checked", until the answer comes. Open below |
| The print ended while spooled was down | The question is asked at the first report after restart, with a note "ended while spooled was off" ([save a print when it starts](save-print-at-start.md)) |
| The result was edited by hand | The edit wins and the question closes ([correct a print after it is recorded](editable-print-results.md)) |
| A plate holds more than one product | "Partly good" asks for a count of each product |
| The count is higher than the plate's | Refused with the plate's total |
| The print has no queue entry | Only stock and cost change |
| The alert cannot be sent | The question stays in the app, with a badge |
| Answered "failed" with a reason after the printer said success | The printer's result is kept. The answer is the one that counts |
| Failed answers and the machine's failure rate | A failed answer by the owner (a rejected part) does not count as the printer failing. Bambuddy keeps them apart |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The answer cannot be saved | "Not saved, try again" | The question stays open |
| The token is expired or used | "This question was already answered", with the answer | The answer |
| The stock correction is refused (the stock was sold) | The number that is missing | The answer is saved, the correction is held for the owner |

## Alternatives

- **No question, trust the printer.** What exists today.
- **Ask only on failure.** Most prints are fine, and the owner can already edit a failure. The case worth asking is a good-looking finish.
- **Count unanswered as failed.** Safe for stock and annoying for the owner.
- **Leave unanswered open for ever.** Honest, and it blocks stock.

## Consequences

- Stock and cost follow what the owner saw, not what the printer thought.
- Each print adds one question, so the owner gets one alert per print.
- Statistics gain a "not checked" share.

## Not in this feature

- Photos of the result: [print photos](print-photos.md).
- Statistics: [print statistics](print-statistics.md).
- The alert system: [phone alerts](../eyes/phone-alerts.md).

## How we know it works

- A preview opening the link records nothing.
- Two taps give one answer.
- An answer of 4 of 5 gives stock plus 4, and the queue shortage plus 1.
- A link from a previous print is refused.
- On the real X2D and the real phone: finish a print, tap the alert on the lock screen, and check the record. Not done.

## Open

- Should an unanswered question count as good, as proposed, or wait? The owner decides. Bambuddy turns it on only on plate release and keeps it off by default.
- Does the owner want an alert for every print, or only for some? The owner decides.
- How the owner reaches spooled from outside the home. Not checked.

## Sources

- Bambuddy: backend/app/services/print_confirmation.py, frontend/src/components/ConfirmOutcomeDialog.tsx, CHANGELOG.md (the entries on the confirmation question, the one-tap link and the reject count)
- spooled: apps/api/src/application/use-case/report-of-print.ts, apps/api/src/application/use-case/advance-queue.ts, apps/api/src/application/use-case/match-run-entry.ts, apps/api/src/domain/services/print-job-stock.ts, apps/api/src/domain/services/job-cost.ts, docs/data-model.md
