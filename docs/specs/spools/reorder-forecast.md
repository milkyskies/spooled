# When to buy more filament

Running out of a filament that sells is expensive. A marketplace order waits, or the owner prints in another colour. Bambuddy forecasts each filament from its usage history. It works out how many grams a day the shop uses, how many days the stock lasts, and the stock level at which to reorder given how long delivery takes plus a safety margin. It sends an alert once when a filament reaches that level and another when the stock will run out before a delivery could arrive.

With this feature, spooled tells the owner which filaments to buy and when. Example: "Elegoo Rapid PETG white: 640 grams on the shelf, about 70 grams a week, so about nine weeks left. Reorder by 20 January." The queue adds a second view: "the queued runs need 410 grams of it".

spooled today marks a spool as low when it holds fewer than 150 grams. The same number is used for every filament, whatever its use. Nothing looks at how fast the shop uses a filament, and nothing looks at the queue.

**Status.** built (as built below) · **Owns.** the forecast of a filament's stock and the reorder point · **Needs.** nothing, richer with the queue · **Size.** medium

## Decision

Proposal: a Running low list on the shelf page, one row per filament that has stock and any use in the last ninety days.

- **Stock.** Remaining grams of every spool of the filament that is not empty, sealed spools included.
- **Rate.** Grams used per day over the last ninety days, counting every recorded print of any outcome and purpose. Days count from the filament's first use inside the window, so a filament bought last week is not diluted by days before it existed. A used-up spool's use counts, because print records never go away. Bambuddy had to fix a spool vanishing from the rate when archived.
- **Days left.** Stock divided by rate.
- **Reorder point.** Rate times delivery days, plus a safety margin of days of use.
- **Alert level.** Reorder when stock is at or below the point. Running out when the days left are no more than the delivery days.
- **Queue need.** Grams the queued runs need of this filament, from the plates' estimates. When the need exceeds the stock, the row says how much is short.

Delivery days and the safety margin are settings, with one pair for the shop. The proposal is five days for delivery and fourteen days of margin. Fourteen is Bambuddy's default. Five is a guess for Amazon Japan, never measured.

Alerts to the phone belong to [phone alerts](../eyes/phone-alerts.md). This feature only owns the list and the numbers.

## Behaviour

1. The shelf page shows Running low above the spools, empty when nothing is low.
2. Each row names the filament, the stock, the days left, and the date to reorder by.
3. A row marked Out soon means the stock lasts less than the delivery time.
4. A filament can be set to Stop watching, such as one the owner no longer buys. It leaves the list until switched back.
5. Tapping a row opens the filament with its spools.

## Edge cases

| Situation | What happens |
|---|---|
| The filament has fewer than two runs on two different days in the window | No rate. The row says "not enough use to forecast" and no date appears |
| The filament was used in a burst last month and not since | The rate is the average over the window, so it falls slowly. Bambuddy weights recent use more, with a thirty-day half-life. Which suits this shop is open |
| The owner does not print for a week | The rate falls a little. The forecast stays an estimate |
| The owner buys a spool | The stock rises at once and the row may leave the list |
| A recorded remaining weight is wrong | Everything follows it. A weighing corrects it through the spool adjust control |
| A failed or personal print used the filament | It counts as use, because the grams are gone |
| A print has no recorded grams | It adds nothing to the rate. The row says how many runs lack grams |
| Two spools of one filament, one nearly empty | Their grams add up. The shelf still shows each spool |
| A spool's remaining grams are zero, though its status says open | It adds nothing to stock |
| Filament is split into two records for the same colour | Forecast apart. spooled has no way to link them, so the owner merges by using one record |
| The queue needs more than the stock | The row shows the shortfall even when the history says plenty of time |
| The owner changes delivery days | Every row is recomputed at once. Nothing is stored |
| Two phones or an assistant look | The list is derived from records, so all agree |
| spooled restarts | Nothing is lost, since nothing is stored beyond the settings |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Print records cannot be read | The forecast could not load | Settings |
| A setting is not a whole number of days | The field is refused with its limits | The old value |

## Alternatives

- **Keep the fixed low line of 150 grams.** It cannot tell a filament used daily from one used yearly.
- **Forecast from the queue only.** Exact for known orders, blind to the next order. The queue need is shown as a second figure instead.
- **A rate that follows the last week.** Reacts faster and swings with every burst.
- **Per-filament delivery times.** Real for shops that differ, and more to maintain. A single pair first.

## Consequences

- The owner stops finding out on the day a spool runs dry.
- The forecast says nothing for new filaments until two days of use exist.
- Delivery days become a setting nobody has measured. A wrong value moves every date.
- The list must not nag about filaments the owner dropped, so Stop watching is part of the first version.

## Not in this feature

- Ordering or opening a shop page: Bambuddy links to suppliers, and nobody here asked.
- Comparing prices between shops.
- Sending the alert: [phone alerts](../eyes/phone-alerts.md).
- Counting use by supplier: [print statistics](../records/print-statistics.md).

## How we know it works

- A filament used 100 grams over ten days, with 200 grams left, shows twenty days.
- A filament with one run shows no forecast.
- Buying a spool removes the filament from the list.
- The queue need of two runs of 50 grams each shows 100.
- Stop watching removes the row and switching back restores it.

## As built

- The rows, the numbers and the settings follow [the data model](../../data-model-phase-2.md#q-spool-upkeep).
- The shelf shows only rows that are low, out soon or short for the queue. A filament with no forecast is in the API and the tool, and not on the page.
- Recent use is not weighted more, and runs with no recorded grams are not counted.
- The list is not on the Now page, and a row does not open its filament.
- Stop watching is stored in the reorder settings.

## Open

- What delivery days and margin fit? The owner decides.
- Should recent use weigh more, as in Bambuddy? The owner decides after seeing real numbers.
- Should the list also show on the Now page? The owner decides.

## Sources

- Bambuddy: backend/app/services/stock_forecast.py, CHANGELOG.md (forecast and alerts, issues 2955, 3399, 3407)
- spooled: apps/web/src/features/shelf, apps/web/src/features/now/components/ams-strip.tsx, apps/api/src/application/use-case/list-spools.ts, apps/api/src/infrastructure/db/print-job-repository.ts, docs/data-model.md
