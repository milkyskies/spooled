# Prints owed for orders

A customer order is a promise to print. When a run fails, the promise still stands, and the queue must still hold a run for it. Bambuddy handles this with batches. A batch states a target count per plate, and a failed or cancelled run does not count toward the target, so the batch still owes the print. One button queues every run still owed.

spooled already does most of this, in a different shape. Demand is counted in items, not plates. A product is short when its stock is below its stock target, and stock below zero means items owed to paid orders. The queue planner turns every shortage into queued runs of the plates that make the product, assigns owed items to the paid orders due last, and adds nothing the second time. A failed or cancelled run from the printer leaves its queue entry waiting, so the run is still counted as owed.

What spooled lacks is a button on the phone. The planner is reachable only through the assistants' tools and the server's interface. The owner cannot see what is owed, and cannot queue it, without asking an assistant.

**Status.** built · **Owns.** what counts as owed and how the owner queues it · **Needs.** nothing · **Size.** small

## Decision

Proposal: keep the planner and its counting as they are. Add one Owed panel to the queue page with two parts: a preview of what the planner would add, and one Queue what is owed button that adds it after a confirmation.

The preview lists, per plate, how many runs would be added and for which order, with the due date. It also lists products that are short and that no plate makes, so the owner sees why those cannot be queued.

Pressing the button never starts a print and never touches the printer. It only adds waiting runs to the queue.

## How spooled compares with Bambuddy

| Question | Bambuddy | spooled today |
|---|---|---|
| What states the demand | A target quantity per plate in each batch | A stock target per product, and the items paid orders owe |
| A failed run | Does not count, so the target is owed again | The entry returns to waiting with its checklist unticked, so the run is still counted |
| A run the owner cancels on purpose | Does not count, so it is owed again | A cancelled entry no longer counts as supply, so the next planning adds it back if the shortage remains |
| Run twice | Dispatch clones only what remains | Adds nothing the second time |
| Printing now | Counts toward the target | Counts as supply while the entry is printing |
| The button | One button queues the rest | Only through the assistants' tools |
| Plate not ready | Not a concept | The planner adds the run anyway so no order is left out. The readiness shows on the entry |

Bambuddy's per-plate target suits a batch of identical plates. The owner sells items from several plates, so spooled's counting by item is kept.

## Behaviour

1. The owner opens the queue page. The Owed panel shows a short count, such as "3 runs owed".
2. Tapping the panel shows the preview, ordered by due date. Runs for orders come first.
3. Tapping Queue what is owed asks once, naming the number of runs.
4. After confirming, the runs appear in the queue and the panel says nothing more is owed.
5. If nothing is owed, the panel says so and the button is hidden.

## Edge cases

| Situation | What happens |
|---|---|
| Two phones, or a phone and an assistant, press the button together | The planner runs under the queue lock. The second press adds nothing and says so |
| The preview is older than the press | The press plans from the current books. The confirmation names the number of runs the server added, which can differ from the preview |
| A run failed on the printer | The entry is waiting again. The panel shows it as already queued, so the button adds no duplicate |
| A run failed from Studio, with no queue entry | The shortage remains, so the preview offers a new run |
| The owner cancelled a run for an order on purpose | The preview offers it again while the order still needs the item. The panel says so. To stop it, cancel or ship the order, or lower the stock target |
| An order is cancelled or refunded | Its items return to stock. A run already queued for it stays queued and still counts as supply. Whether the queue marks it is not checked |
| The product has no plate | Listed as not plannable, with the number short |
| The product is made from several plates | Runs are counted from the whole set. Parts already printed count |
| The product is retired | Only the items owed to buyers are planned, never the stock target |
| A plate is not ready, such as a stale slice | The run is added with its warnings, and the owner decides later |
| The queue holds a personal or test run of the same plate | It covers no shortage, so the planner still adds the stock run |
| The printer is printing the plate right now | That entry counts as supply. No run is added for it |
| spooled restarts while the button is pressed | The planner runs in one transaction, so either all runs are added or none. The phone shows a failure and the owner may press again |
| The printer is offline | No effect. Queueing needs no connection |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The planner cannot read the books | Could not work out what is owed, try again | Nothing is added |
| The write fails part way | Nothing was added, try again | The transaction undoes everything |
| The preview cannot load | The panel shows the failure and hides the button | The queue is unchanged |

## Alternatives

- **Copy Bambuddy's batches with a target per plate.** Needs a second way to say what is wanted, next to stock targets and orders. Two sources of demand drift apart.
- **Plan on a timer or when an order arrives.** The owner would find runs in the queue without having asked. A button is explicit.
- **Leave it to the assistants.** Works today, but the owner on a phone cannot look without asking.

## Consequences

- The owner sees what the shop owes before deciding what to print.
- Pressing the button repeatedly is harmless.
- A deliberate cancel needs a second action, such as changing the target, or the planner brings the run back.

## Not in this feature

- Starting a print from the queue: [start print](../control/start-print.md).
- Times for each queued run: [queue times](../control/queue-times.md).
- Changing how demand is counted, such as per-plate targets.

## How we know it works

- A paid order for three items with none in stock gives the runs needed to make three, and pressing again gives none.
- A failed run keeps the owed count the same.
- Two simultaneous presses add the runs once.
- A retired product with a stock target adds nothing for stock.
- With the real printer: a print that fails leaves one owed run in the preview.

## As built

- `GET /api/queue/owed` and the `ListOwedPrints` tool return the runs the planner would add (plate, order, due date) and the products no plate makes. Both read the same books as `PlanQueue`, so the preview equals what the button adds.
- The Owed panel sits on the Now page under the queue. It counts runs by plate, shows the first due date and the unplanned items, and asks once inline ("Queue 2 runs?") because the app has no dialog component.
- Each order under To ship lists the plates still to print for it.
- A deliberate cancel is re-added, as proposed. The panel says so in a fixed note under the runs: "A run you cancelled is offered again while its order still needs the item. To stop it, cancel or ship the order, or lower the stock target." The note shows whenever runs are owed.
- The headline says "Nothing is owed" only when no run is owed and every product has a plate. With only products that no plate makes it says "Nothing to queue".

## Open

- Should a deliberate cancel stop the planner from re-adding the run? The owner decides. Built as the proposal says: no.
- Should the panel also show on the Queue tab? It is on the Now page only.

## Sources

- Bambuddy: backend/app/services/print_batch.py, README.md (batch orders)
- spooled: apps/api/src/application/use-case/plan-queue.ts, apps/api/src/domain/services/plan-queue.ts, apps/api/src/application/use-case/start-queued-plate.ts, apps/web/src/features/queue, docs/data-model-phase-2.md (part F)
