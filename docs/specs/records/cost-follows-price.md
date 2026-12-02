# Cost follows a corrected spool price

A spool's price decides what every gram of filament cost. Bambuddy stored the price on each usage record at the moment the print finished. When the owner corrected a price afterwards, nothing changed until a Recalculate button re-read the spool, and even then it first read the old figures back. Bambuddy fixed this in its issue 3414 by repricing the stored rows.

spooled never had that problem for recorded prints. A job's filament cost is worked out each time it is read, from the grams taken from each spool and that spool's price today. A corrected price therefore changes every print's cost, every unit cost, every design's spending and every margin on the next read. The estimate of a plate's cost uses the price of the most recently bought spool of each filament.

The gap was on the other side: a price could not be corrected. A typed price of 2,980 yen instead of 1,980 stayed wrong for good. A purchase can now be corrected.

**Status.** built: costs follow the spool as they always did, and correcting a price is built, on the Shelf, and assistants preview it through the MCP tool `PreviewSpoolPurchase` and save it through `CorrectSpoolPurchase` · **Owns.** how a spool's purchase facts are corrected and what that changes · **Needs.** nothing · **Size.** small

## Decision

Proposal: let the owner correct a spool's price, shop, purchase date and net grams, on the phone and through the assistants' tools. Costs are not recomputed or stored, because they already follow the spool on every read. No Recalculate button exists, and none is added.

Before saving a price, the phone shows what the change moves: how many recorded prints use the spool, and the change in their total cost. The owner confirms once.

## Behaviour

1. The owner opens a spool and taps Correct purchase.
2. The form shows price, shop, purchase date and net grams as recorded.
3. After a change, the form shows the effect, such as "14 prints use this spool, their cost goes up 1,000 yen in total". The effect is computed when the form is open, not stored.
4. The owner confirms. The spool saves, and every cost reads the new price from then on.

Remaining grams, status and notes keep their own adjust control. Correcting a purchase never moves them.

## What else moves

| Figure | Moves when the price changes |
|---|---|
| Cost of each recorded print | Yes, by the grams taken from this spool |
| Unit cost of products and the share of failures | Yes |
| Spent per design and margin per listing | Yes |
| Own prints report | Yes |
| The cash total | Yes, because it adds spool prices |
| The year report | Yes, in the year of the purchase date. A past year's report changes silently |
| A plate's estimated cost | Yes when this spool is the most recent purchase of its filament |

A change of purchase date can move a spool into another year of the year report. A change of net grams changes the price per gram, so the cost of every print on the spool changes too.

## Edge cases

| Situation | What happens |
|---|---|
| The spool is empty | It can still be corrected. Its past prints keep following it |
| The new price is the same as before | Nothing is saved and nothing is said |
| The price is zero | Not checked whether the system accepts zero. If it does, the spool is free and its prints cost nothing in filament |
| The new net grams are below the recorded remaining grams | Refused, with both numbers. The owner adjusts the remaining grams first |
| Two phones correct the same spool | The save carries the price it replaces. If the stored price changed in between, the second save is refused and shows the current figures |
| An assistant corrects a price while the owner has the form open | Same as two phones |
| The form is saved twice by a repeated tap | The second save finds nothing to change and says so |
| The year of a purchase date has been reported to the tax office | Not checked. The page names the year report that will change, so the owner knows |
| The connection drops on save | The form shows the failure, keeps the typed values and nothing changes |
| spooled restarts during the save | The save is one write, so either the old or the new values remain |
| Prints are being recorded as the price is corrected | Each read uses whichever price is stored at that moment. A print recorded a second earlier shows the new price after the change |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| A value is not allowed, such as a negative price | The field named and the rule | The old values |
| The spool no longer exists | Spool not found | Nothing |
| The effect cannot be worked out | The change can still be saved, and the form says the effect is unknown | Nothing until confirmed |

## Alternatives

- **Store the price on each usage row and add a Recalculate button.** What Bambuddy has. The stored copy is what went wrong there.
- **Keep the old price for past prints and apply a correction only going forward.** A typo is then never fixed in the books. A price that changed on purpose is a new spool.
- **Keep a history of price changes.** Useful for audit, and a larger change than this feature needs. Open below.

## Consequences

- A corrected typo fixes every figure at once, without a separate step.
- Past reports can change when a purchase is corrected. The confirmation names this.
- Nothing remembers the old price. A mistaken correction has to be corrected again by hand.

## Not in this feature

- Splitting one purchase across several spools or adding shipping to the price.
- Prices per kilogram as quoted by a shop, as Bambuddy keeps for comparing suppliers.
- Changing what a spool contains: filament, material or colour.

## How we know it works

- Correcting a spool's price changes the cost of a recorded print by grams times the price difference per gram, rounded once.
- The effect shown in the form equals the change seen afterwards.
- The year report moves when the date or price moves.
- Two correcting phones: the second is refused and shows the new figures.

## As built

- Costs are computed on every read, not stored. There is no cost to reprice and no Recalculate.
- The effect is the sum over the spool's recorded prints of the new filament cost minus the old, each print rounded to whole yen as shown. The preview and the saved correction compute it the same way. A correction that changes nothing writes nothing.
- The confirmation names each year report that changes. A year before the current Japan year is marked closed, because it may already have been reported.
- A stale save answers 409 with the current figures unless the stored facts already equal the requested ones, which is what makes a repeated tap harmless. A change of net grams to below the remaining grams answers 422 with both numbers. A price alone is saved even when the spool was weighed above its net grams.
- A save sends only the fields the owner changed, and names the four facts it saw as the ones it replaces. A spool that changed meanwhile shows the newer figures with Reload, which keeps what was typed.
- The owner saves in the app. An assistant saves through `CorrectSpoolPurchase`, which takes the same body, refuses a spool whose purchase changed since `replaces`, and is kept in the agent-write log under the key's name. `PreviewSpoolPurchase` still only previews.
- Zero is accepted as a price.

## Open

- Should a log of price corrections be kept? The owner decides. Nothing keeps one now.

## Sources

- Bambuddy: backend/app/services/usage_repricing.py, CHANGELOG.md (Recalculate costs, issue 3414)
- spooled: apps/api/src/domain/services/job-cost.ts, apps/api/src/domain/services/filament-cost.ts, apps/api/src/domain/services/plate-cost.ts, apps/api/src/application/use-case/adjust-spool.ts, apps/api/src/application/use-case/record-spool-purchase.ts, apps/api/src/infrastructure/db/print-job-repository.ts, docs/data-model-phase-2.md (parts B and J)
