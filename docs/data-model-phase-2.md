# Phase 2 data model

The contract for the work after phase 1. Conventions from `data-model.md` apply: uuid v7 ids, integer yen, `numeric(10, 2)` grams, `date` for days, `timestamptz` for moments, `createdAt` and `updatedAt` on every table, text statuses with check constraints.

Four workers build parts A, B, C and E at the same time; part D waits for C. Each part adds its own migration. Whoever merges second regenerates their migration on top of `main` (see "Migrations" at the end).

## A. API keys

### api_key
- `id`, `name` (unique, such as `moss`, `muse`, `claude`), `keyHash` (unique, sha256 hex of the key), `revokedAt` (nullable), `lastUsedAt` (nullable).

Rules:
- A key is 32 random bytes, base64url, prefixed `spk_`. Only its hash is stored. `pnpm --filter @spooled/api key:create <name>` creates one and prints it once. `key:revoke <name>` revokes it.
- Every `/api/*` route and `/mcp` require `Authorization: Bearer <key>`, except `GET /api/health`, `GET /api/openapi.json` and `/api/docs`. A missing, unknown or revoked key gets 401 with no detail about which.
- The stdio MCP entry point needs no key: it runs as a local process the machine owner started.
- The key's name is available to use cases as a `CurrentActor` service and appears on every request log line. Rows do not store it yet.

## B. Settings and cost

### setting
- `key` (primary key text), `value` (jsonb), `createdAt`, `updatedAt`.
- Known keys: `printerWatts` (number, default 150), `electricityYenPerKwh` (number, default 31). Reading a missing key returns its default.
- A value has at most two decimals. Watts run from 0 to 10,000 and yen per kWh from 0 to 1,000.
- `GET` and `PATCH /api/settings`, and the tools `GetSettings` and `UpdateSettings`.

### Derived values
- Electricity cost of a job: `minutes / 60 × printerWatts / 1000 × electricityYenPerKwh`. A job with no `minutes` has electricity cost `null`.
- Costs are worked out when read, so changing a setting reprices every recorded job.
- Total cost of a job: filament plus electricity, summed exactly and rounded half up once to whole yen. A job with no `minutes` totals its filament alone.
- Unit cost of a product over a date range of `startedAt`:
  - Only jobs with purpose `stock` count. A personal, gift or test print adds no items and no cost.
  - Each successful job's total cost is split across its outputs by quantity. A job that made 3 of product X and 1 of product Y gives X three quarters of its cost.
  - Failed and cancelled jobs add their total cost to the design they name, spread over every item of that design produced by successful jobs in the range.
  - Unit cost = (direct cost + failure share) / items produced. No items produced means `null`.
- Print job results gain `electricityCostYen` and `totalCostYen`. A new use case and tool `GetProductCost` takes a SKU and an optional date range (`startedFrom` included, `startedBefore` excluded), is served at `GET /api/products/:sku/cost`, and returns `itemsProduced`, `directCostYen`, `failureShareYen` and `unitCostYen`. It also returns the parts of the cost: `madeOf` (one line for each filament with its grams in one item, then electricity and failures, whose yen add up to `unitCostYen`; the rounded yen are shared by largest remainder so the lines add up exactly), `boughtWith` (parts, then packaging, each as quantity × price now) and `totalYen` (`unitCostYen` plus every bought line, null while no item was produced). The lines come from the same computation as the unit cost, so a corrected spool price, a set or alternative plates change them together.

## C. Platforms, listings, orders, shipping

### platform
- `id`, `key` (unique: `minne | creema | base | mercari | mercari_shops | booth | etsy | other`), `name`.

### platform_fee
- `id`, `platformId`, `startsOn` (date), `percentBasisPoints` (int, 1067 means 10.67%), `fixedYen` (int, default 0), `appliesTo`: `items | items_and_shipping`.
- The fee rule for an order is the one for its platform with the latest `startsOn` on or before the order date.
- The order date is the day of `orderedAt` in Japan. `(platformId, startsOn)` is unique, and setting a fee for a stored pair replaces the rule.
- Seed rows in the migration, starting 2026-01-01: minne 1066 bp on `items_and_shipping`, Creema 1067 bp on `items_and_shipping`. Other platforms get no seed fee; the agent records them when known.

### listing
- `id`, `productId`, `platformId`, `priceYen`, `url` (nullable), `status`: `draft | live | paused | ended`, `startedOn` (nullable date), `endedOn` (nullable date).
- The texts, images, shop rules and sizes of a listing are part M.

### listing_price
- `listingId`, `priceYen`, `changedOn` (date). Primary key `(listingId, changedOn)`. Every price set on a listing, including the first, adds a row.
- A new listing dates its first price `startedOn`, or today without one. A later price is dated today, and a second price on one day replaces the first.

### sale_order
`order` is a reserved word, hence the name.
- `id`, `platformId`, `platformOrderId` (unique together with `platformId`), `orderedAt`, `status`: `paid | shipped | delivered | cancelled | refunded`, `itemsTotalYen`, `shippingChargedYen` (default 0), `feeYen`, `feeSource`: `rule | actual`, `notes` (nullable).
- On record, `feeYen` comes from the fee rule, rounded half up, with `feeSource: rule`. An agent can later set the platform's actual fee, which sets `feeSource: actual`. A stored fee never changes when a rule changes later.
- The percentage is rounded to whole yen and `fixedYen` is added. With no rule in force on the order date, recording the order fails, because a fee of zero would overstate the net.
- `itemsTotalYen` defaults to the sum of `quantity × unitPriceYen`; the agent passes it when a discount changed the total.
- Recording an order with a `platformOrderId` that already exists returns the stored order unchanged.

### sale_order_item
- `orderId` (cascade delete), `productId`, `listingId` (nullable), `quantity` (int > 0), `unitPriceYen`. Primary key `(orderId, productId)`.

### shipment
- `id`, `orderId`, `method`: `yu_packet | click_post | nekopos | yu_pack | other`, `postageYen`, `trackingNumber` (nullable), `shippedOn` (date). Recording a shipment sets the order `shipped` if it was `paid`.

### Derived values
- Net of an order: `itemsTotalYen + shippingChargedYen − feeYen − postage of its shipments`. Product cost is not subtracted yet; part D adds it.
- Tools: `RecordOrder` (platform key, platform order id, items by SKU, totals), `RecordShipment`, `UpdateOrder` (status, actual fee, notes), `ListOrders` (platform, status, date range), `CreateListing`, `UpdateListing` (price, status, url), `ListListings`, `SetPlatformFee`, `ListPlatforms` (with current fee rule).

## D. Stock, packaging, expenses, yearly report

Built after C is merged.

### stock_movement
- `id`, `productId`, `quantity` (int, positive in, negative out), `reason`: `printed | sold | returned | defect | adjust`, `printJobId` (nullable), `orderId` (nullable), `at`, `notes` (nullable).
- Recording a successful print job with purpose `stock` adds a `printed` movement per output. A job with any other purpose keeps its outputs and adds no movement. Changing a job's purpose later appends correcting `printed` movements (part H). Recording an order adds a `sold` movement per item; cancelling or refunding a paid order adds `returned`. Both happen in the same transaction as the record. Stock of a product is the sum of its movements and may go negative, which flags an unrecorded print.
- A paid order is one whose status is `paid` when `UpdateOrder` cancels or refunds it. A shipped or delivered order returns nothing, because its items have left; a parcel that comes back is a manual movement.
- `returned` movements negate the order's `sold` movements, once per order. Setting the order back to `paid` keeps them.
- `RecordStockMovement` takes `defect` or `adjust` only. A `defect` quantity is negative.
- Print jobs and orders recorded before this table existed have no movements.
- `SetProductPackaging` replaces the whole list of a product, parts and packaging together. Order margins and listing costs subtract the whole list, so a part lowers the profit like packaging does. Selling a product does not take its parts out of any stock.

### packaging_item
- `id`, `name` (unique), `unitCostYen`, `notes`, `kind`: `packaging | part` (default `packaging`). A packaging item ships with a product. A part is bought and goes into it, such as an ESP32 or a magnet. Both kinds are listed for a product with `SetProductPackaging` and are priced at what the item costs now.

### product_packaging
- `productId`, `packagingItemId`, `quantity`. Primary key `(productId, packagingItemId)`.

### expense
- `id`, `spentOn` (date), `category`: `equipment | tools | parts | supplies | packaging | filament_other | shipping_supplies | fees | other`, `description`, `vendor` (nullable), `amountYen`, `depreciationYears` (nullable int; set for equipment over 100,000円).
- `parts` (部品) go into something that is sold, such as an ESP32, an LED, screws or an acrylic sheet. `supplies` (消耗品) are used up while making and bought again, such as sandpaper, tape, glue and paint. `tools` are things that last.
- `UpdateExpense` (`PATCH /api/expenses/:id`) changes `spentOn`, `category`, `description`, `vendor`, `amountYen` or `depreciationYears`. A missing field stays unchanged, and `null` clears `vendor` and `depreciationYears`. `DeleteExpense` (`DELETE /api/expenses/:id`) removes the row and returns it. An unknown id answers `ExpenseNotFound`, 404 over HTTP.

### Derived values
- Order margin: net of the order minus, per item, `quantity × (product unit cost over the 12 months before the order + packaging cost of that product)`.
- The margin of an order is `null` when any item has no unit cost. The unit cost is the rounded `unitCostYen`, and the packaging cost uses current packaging prices. Cancelled and refunded orders get a margin the same way.
- Yearly report for a calendar year: revenue (items and shipping charged on orders not cancelled or refunded), platform fees, postage, spool purchases, expenses without depreciation, depreciation (straight line by month from `spentOn`), and profit. Served as JSON at `GET /api/reports/year/:year` and as CSV with `?format=csv`, and as the tool `GetYearReport`.
- An order belongs to the year of `orderedAt` in Japan. Postage counts in the year of `shippedOn` whatever the order's status. Spools count by `purchasedOn` and expenses by `spentOn`.
- Depreciation counts the month of purchase as the first month. Rounding the running total makes the years add up to the price.
- The CSV has a `field,value` header and one row per JSON field.

## E. Printer listener

### printer_slot
- `slot` (primary key text: `ams1-1` … `ams1-4`, `ams2-1` … , `external`), `spoolId` (nullable FK spool), `updatedAt`.
- Tool `LoadSpool` puts a spool in a slot, and `ListSlots` shows them.

### print_job change
- Add `needsReview` (boolean, default false) and `reviewNote` (nullable text). A job the listener cannot fully attribute is stored with `needsReview: true` and a note that says what is missing. `ListPrintJobs` gains a `needsReview` filter.

### Behaviour
- Off unless `PRINTER_HOST`, `PRINTER_SERIAL` and `PRINTER_ACCESS_CODE` are set. It connects to the printer's LAN MQTT broker over TLS on port 8883 as user `bblp`, subscribes to `device/<serial>/report`, and reconnects with backoff.
- When a print ends (`gcode_state` turns `FINISH` or `FAILED`), it records a job: `source: printer`, `printerJobId` from the [run's ids](#running-prints) and its start second, `plate` from `subtask_name`, outcome, start and end times, minutes. The purpose is that of the queue entry of the run, whatever the outcome, else `stock` (part F).
- Grams per filament come from the print's `.3mf` on the printer (`Metadata/slice_info.config`, `used_g` per filament), fetched over FTPS on port 990 with the same credentials. Each filament's tray maps to a slot, and the slot to a spool. An unmapped slot or a slot with no spool gives `needsReview`. A file that cannot be read leaves the [grams from the plate](#grams-from-the-plate).
- A failed or cancelled print records the grams of the layers it reached. The sliced file's feed up to the last layer, divided by the whole feed of each filament, gives the share, and `gramsEstimate` is `layers`. When the file cannot give a share, a print that reported its layer count is charged the plate's grams times the layers printed over all layers, with `gramsEstimate: layer-count` and `needsReview` (a file whose layer count differs from the printer's is the same case). A print that reported no layer falls back to the progress (`mc_percent`), with `gramsEstimate: progress`. A print that fails before the first layer stores no layer, so it takes the progress share too. The layer in progress counts in full, and the feed before layer 1 is part of the whole. The charge goes through the same code as any other charge.

### printer_sample
- `at` (timestamptz, primary key), `nozzle`, `nozzle_target`, `bed`, `bed_target`, `chamber` (all real, nullable). One row a minute while the printer is connected and printing, paused or heating. Rows older than 30 days are deleted every hour. A repeated `at` is ignored.

### Running prints
A print is written down in `running_print` while it is on the printer, so a restart of the server loses nothing. The row also holds the highest layer the printer reported (`lastLayer`) and the layer count it reported (`layerCount`), both optional in the stored JSON. A layer counts only while the print runs, from 1 up to the count, with the progress between 0 and 100, so a stale layer at the start and a reset to 0 at the end are ignored. A row is not a print job. No list, total, cost, stock figure, queue, report, API route or MCP tool reads the table.

- A row is stored once the printer reports `RUNNING` or `PAUSE` with a plate name. It holds the run (the first moment seen, the [ids and start time](#ids-of-a-run), the `printerJobId`, the plate name, the progress, the tray mapping, the cancel facts, the file address, the plate's grams and whether the first layer was handled), the nozzles and build plate, and the spool in each slot at that moment.
- Progress is saved at most once a minute, and every other fact as it changes. A write that fails is tried again at the next report.
- At the first layer the saved [printer codes](#l-nozzles-and-build-plates), the row's nozzles and build plate, and the handled first layer commit together. A restart keeps what was linked and does not link the run a second time.
- After a restart the newest unended row is followed again, as after a dropped connection. An older unended row is closed as "end not seen".

#### Ids of a run
The printer can show the previous print's ids and start time while it prepares the next print, and in the first `RUNNING` reports. A run therefore holds its task id, job id, subtask id and `gcode_start_time` each as `Unknown`, `Provisional(value)` or `Confirmed(value)`. An empty id and the id `0` are no id.

A run that appears takes what the printer shows then as `Provisional`. A dropped connection forgets those four fields of the earlier reports, so a later run cannot take them.

The task id and the start time tell prints apart. Each follows this table. The job id and the subtask id are held the same way and only name the job.

| The run holds | A report gives | Over one connection | After a drop or a restart |
|---|---|---|---|
| `Unknown` | nothing | same print, still `Unknown` | no match |
| `Unknown` | `b` | same print, takes `b` | no match |
| `Provisional(a)` | nothing | same print, keeps `a` | no match |
| `Provisional(a)` | `a` | same print, keeps `a` | match |
| `Provisional(a)` | `b` | same print, takes `b` in place of `a` | another print |
| `Confirmed(a)` | nothing | same print, keeps `a` | no match |
| `Confirmed(a)` | `a` | same print, keeps `a` | match |
| `Confirmed(a)` | `b` | another print | another print |

A value the run takes or keeps is `Confirmed` or stays `Provisional`. "Shown before" is the value in the last report of a rest (`IDLE`, `FINISH` or `FAILED`) on this connection. For a run that takes the place of another, "shown before" is what the other run held.

| Shown before the run | Given while `RUNNING` | Given in another state | Run past its first layer |
|---|---|---|---|
| another value, or no value | `Confirmed` | `Provisional` | `Confirmed` |
| the same value | `Provisional` | `Provisional` | `Confirmed` |
| not seen, as for a print joined partway | `Provisional` | `Provisional` | `Confirmed` |

The table also applies to a held `Provisional` value at every later report of the run. A held value can therefore become `Confirmed` though no report repeats it. A `Confirmed` value never changes. A run is past its first layer once a `RUNNING` report gives layer 2 or higher while the progress is above 0 and below 100 percent.

After a drop or a restart:

- An idle printer, or a task id or start time that the table calls another print, ends the held run as "end not seen". The run the printer shows is followed as a new one. A report without a `gcode_state` follows the new run in the state last reported, and on a new connection waits for a state.
- A report without the held start time also ends the held run when it shows less progress, another plate name, or a running print after a report that the print ended. A held start time known to be the previous print's does not count here.
- A full report (`msg: 0`) resumes the held run only if the task id or the start time is a match. Until a full report arrives, a partial report records nothing.
- A full report of `FINISH` or `FAILED` can repeat the previous print's end. For a run never seen `RUNNING`, spooled resumes on such a report only if a matching value is `Confirmed`, or is known to differ from the one shown before. Otherwise a stored run is closed as "end not seen", and a run not yet stored is dropped. Nothing records the previous print again.

The job id and the start of a run:

- The own values of a run are all its values except a `Provisional` one equal to the value shown before.
- `printerJobId` is the first own value among the task id, the job id and the subtask id, else the word `print`, followed by the second of the start. It follows the run until the value in it is `Confirmed`, and never changes after that.
- A run seen going from rest into a print starts when spooled first saw it. Another run starts at its own `gcode_start_time`, if that is no later than the first sight. A run first seen preparing counts a `gcode_start_time` only once it is `Confirmed` or is known to differ from the one shown before, and otherwise starts at the first sight. Any other run without a start time has an unknown start.

An end is recorded in two steps:

- The end is stored in the row first, with the spool in each slot then.
- The job is then recorded and the row removed, in one transaction with its [spool charges](#print_job_spool_charge), spool weights, stock and queue entry. An end stored or settled twice gives one job and one set of charges. A slot is charged to the spool it held when the row was first stored. The spool it held at the end counts when it held none at first, or when the printer left it `asked`.
- A failed attempt is tried again after 10 s, 30 s, 1 min, 2 min, 5 min, 5 min, 10 min, 15 min and 20 min, and every ended row is tried when the server starts. After the tenth failure the job is recorded with no grams and `needsReview`. If that fails too, the row waits for the next start.
- An end first reported after a dropped connection or a restart belongs to the run when the run's task id is `Confirmed` and the report gives that task id. The job is recorded as an end seen live, with the time of that report as its end time and a note giving the seconds since spooled last heard the run. The printer reports no end time of its own. Any other end first reported then gives a job with no end time, no minutes and `needsReview`.
- A run with an end not seen gives a `failed` job with no end time, no minutes and no grams, with `needsReview`. Its queue entry stays as it was.

### Grams from the plate
A sliced file that cannot be read leaves the grams of the recorded plate, matched by the print's `subtask_name`.

The plate's grams stand in only for a file that says nothing about the plate:

- A file that was read and does not hold the printed plate puts the name match in doubt, and nothing is charged. A file with several plates and no plate number from the printer does the same.
- A plate number above 1 charges nothing from the plate, because one `subtask_name` can cover every plate of a Bambu Studio project.

Reading and trusting the plate:

- The listener reads the plate when it first sees the run printing under a plate name, and keeps what it read with the run. A plate sliced again during the print changes nothing.
- The plate is trusted when one plate has the name, its slice is current as [Ready to print](#the-checks) defines it (the report says current, and no filament of the plate changed after the report), it lists filament grams, and nothing about the plate changed after the start.
- For a run the listener joined partway, such as a print already running when spooled first connects, the printer's `gcode_start_time` must be at least 5 minutes after the plate's last change (the 5 minutes allow for the printer's clock). Without a start time the plate is not trusted.

After a dropped connection or a restart the remembered plate counts only when the reports prove that the printer is still on the same run:

- A full report (`msg: 0`) shows the run still going, with the task id and the `gcode_start_time` the printer gave before, the same plate name, no less progress, no lower layer and the same layer count. A printer that gives no start time, such as the X2D, is proven by the task id alone while the report has none either.
- A report that shows the print ended before that proof, or less progress, loses the proof for good. A run with no task id cannot be proven, and a run that held a start time cannot be proven by a report without one.
- An unproven run charges nothing from the plate. A readable sliced file is charged as always.

Charging:

- The slot the printer reports decides the spool. Each tray the print used must hold a filament the plate lists, and each listed filament must be in exactly one of those trays. Anything else charges nothing for the whole print.
- A charged print has `gramsEstimate: plate`. Its review note gives the reason the file was not read, says that the filament flushed as the print starts is not counted, and says that the grams may differ if the print used an older slice. No report shows an older file being printed again from the printer's screen. A successful print charged this way needs no review. A stopped print takes the share of its progress.
- A print that charges nothing has `needsReview: true`, and its note says why the plate's grams were not used.

## Migrations

Each part adds one migration with `pnpm --filter @spooled/api db:generate`. When `origin/main` gained a migration after you branched, merge main, delete your own migration folder, and generate it again, so the migration chain stays linear.

### What the real X2D sends
Seen on our X2D (firmware 01.03.00.00) in a capture of the anchor print on 2026-12-02, from layer 8 of 355 to the finish: 4,036 print reports. Not seen: the start of a print, a pause, a cancel, an open door, the time after `FINISH`, and a print on the left nozzle.

- **Every report is full.** All 4,036 `push_status` reports carry `msg: 0` and every field, 9 KB each. No partial report arrived. They come about every 1.2 seconds (10th to 90th percentile 1.05 to 1.37 s, about 50 a minute). Printer commands answered on the same topic, and `security`, `info` and `system` messages come now and then.
- **Print ids.** `task_id`, `job_id`, `subtask_id` and `project_id` are the same string for the whole print. `subtask_name` is the plate name, `gcode_file` is `/data/Metadata/plate_1.gcode` and `plate_idx` is 1. `gcode_start_time` is never sent, so `startedAt` stays null until the app sees a start itself.
- **State at the end.** The state stays `RUNNING` at 100 percent. The nozzle target falls to 245 at 100 percent, then to 0 after 16 seconds, then `gcode_state` turns `FINISH` 8 seconds later with `stg_cur` -1, `state` 6 and `mc_stage` 1. Time left reaches 0 at 99 percent, a minute before the print ends. What follows `FINISH` (`IDLE`?) is not seen.
- **Stage.** `stg_cur` is 0 for the whole printing part, which the table words "Printing", and -1 at the finish. `stg` is a list of the stages the print has passed, and is not the current one. The heating and levelling numbers are not seen.
- **Temperatures.** `nozzle_temper` and `nozzle_target_temper` are floats and follow the active nozzle, which is extruder 1 in `device.extruder` (its `state` bits 4 to 7 name the active one). In that list a nozzle's `temp` packs the current value in the low 16 bits and the target in the high ones. `bed_temper` and `bed_target_temper` are floats. There is no `chamber_temper`: the chamber is `device.ctc.info.temp` (37 to 40 degrees, a plain number).
- **Fans.** `cooling_fan_speed`, `big_fan1_speed` and `big_fan2_speed` are strings of coarse steps, and 8 stands for a part fan that the printer sets at 60 percent. The real percent is in `device.airduct.parts`: id 16 part cooling, 32 left auxiliary, 160 right auxiliary, 48 exhaust. All four exist on our X2D, so the exhaust fan is fitted. The exhaust fan ran at 80 percent.
- **Door.** `home_flag` is a negative 32-bit number on the X2D, so bit 23 has to be read with a bit operation. It was 0 (closed) all through. An open door is not seen.
- **Progress.** `mc_percent` (17 to 100), `mc_remaining_time` in minutes, `layer_num` and `total_layer_num` are whole numbers. `percent` and `remain_time` repeat them.
- **Faults.** The `hms` list was empty in all reports, and `print_error` and `fail_reason` were 0.
- **The slot in use.** Tray 2 of AMS unit 0, which is `ams1-3`, as `mapping: [2]` and `ams.tray_now: "2"` say. `tray_now` is "255" for 9 reports. The tray reads `tray_type` PETG, `tray_color` BCBCBCFF, `tray_info_idx` P80e8cc0, `nozzle_temp_min` 240 and `max` 250, `tray_diameter` 1.75, `total_len` 330000, `state` 27 (11 for the 9 reports while nothing was selected). `remain` is -1, `tray_weight` is "0", and `tag_uid` and `tray_uuid` are all zeros, so no remaining amount arrives. An empty tray carries only `id` and `state` 10, and `tray_exist_bits` has the bit of the tray in use. The two external spool slots are in `vir_slot` with ids 254 and 255.
- **Humidity and drying.** The field names below are confirmed on our X2D by a capture of 2026-12-02 with the AMS at rest: `humidity_raw` "20", `info` "11001103" (phase 0, off), `dry_time` 0 and `dry_temperature` -1. The capture of the anchor print above carries none of them. Their first source was the X2D capture in the ha-bambulab test suite and Bambuddy's code. Each unit in `ams.ams[]` has `humidity_raw`, a string with the percentage (39 and 52 in the capture), and `humidity`, a string with the one-to-five index, where a high number means dry. The index is never converted. A unit with no `humidity_raw` has no humidity reading. `dry_time` is the minutes left, 0 while cooling and at rest. `dry_setting.dry_temperature` is the set temperature, -1 at rest. `info` is a hexadecimal number whose bits 4 to 7 are the drying phase: 0 off, 1 checking, 2 drying, 3 cooling, 4 stopping, 5 error, 6 heater out of control. Phase 7 is read as no phase. Unit id 0 to 3 are `ams1` to `ams4` and 128 to 135 are `amsht1` to `amsht8`. Nothing in the capture shows a unit mid-cycle, so the values of `dry_time` and `dry_setting` while drying are as Bambuddy reads them, not yet seen on our printer.
- **Still open.** The plate name while the printer prepares, the cancel codes, where the 3MF is kept and how spooled reads it with Developer Mode off, the fields of a clear, support or TPU spool, and the phone check. The capture holds none of them.

## F. Print queue

Built after D and E are merged. Demand is counted in items; the queue is counted in plates, and each plate run becomes one print job.

### plate
- `id`, `designId`, `name` (unique per design; matches the plate name in `fab/projects/<slug>/plates.toml` and the printer's `subtask_name`), `minutes` (nullable int, the slicer's estimate), `notes` (nullable), `nozzleDiameterMm` (nullable) and `bedType` (nullable). The last two are the setup the plate was sliced for. `sliceCurrent`, `sliceChanged` and `sliceCheckedAt` (all null until reported) are the slice report.

### plate_filament
- `plateId`, `filamentId`, `grams` (numeric > 0): the slicer's estimate for one run. `nozzleMinC`, `nozzleMaxC` and `bedC` (nullable int): the temperatures the filament prints with, read from the finished slice. Primary key `(plateId, filamentId)`. A plate reads it as `filaments`, a list of `{ filamentKey, grams, temperatures }`, empty by default.

### plate_output
- `plateId`, `productId`, `quantity` (int > 0). Primary key `(plateId, productId)`. One plate can make several items, or several products.
- A product made from several plates lists every plate in its set, each with the same `quantity`. Items finished from a set = the lowest count over its plates. `plate_output.joined_at` (nullable, null means since the plate was created) is when the plate joined the set of this product and way. `plate_output.way` (integer, default 1) names alternatives: plates that list a product with the same `way` form one set, and different ways are alternative sets for the same product, such as one big plate or several small ones. `CreatePlate` and `UpdatePlate` refuse a quantity that differs from the set's.
- Runs of a set are counted over successful jobs that took their outputs from a plate, recorded since the newest plate joined the set: when the plate was created, or at the `joinedAt` of its output when it later started listing the product in that way. Changing a quantity, or moving another product of the plate, leaves the start alone. Stock runs are counted apart from all other runs, so a part printed for something else never completes an item for stock.

### Changing and removing a plate
- `UpdatePlate` (`PATCH /api/plates/:id`) changes the name, minutes, notes, filaments, outputs, nozzle diameter and bed type. An omitted field keeps its value, and null clears minutes, notes, nozzle diameter or bed type. A list of filaments or outputs replaces the whole list.
- The outputs of a plate that has print jobs cannot change: 409 `PlateHasPrintJobs`. A job belongs to the plate by `plateId`, or by the plate's name on the same design. Past unit costs split over the plate's outputs, so a change would rewrite past costs. Sending the outputs the plate already has is allowed.
- A change never touches stock or stock movements. A plate that joins a set restarts the count of the set's runs, so an item already in stock is never counted twice.
- `DeletePlate` (`DELETE /api/plates/:id`) removes a plate that no print job and no queue entry of any status uses. Any other plate answers 409 `PlateInUse`.

### plate_version
- `id`, `plateId` (cascades with the plate), `number` (int > 0, unique per plate, 1 for the first), `modelHash` (nullable text, spooled's model fingerprint of the file that began the version; null only for a version with no file), `commit` (nullable text, the fab commit that made the version), `uncommitted` (bool, files were changed but not committed when the plate was sliced), `changed` (nullable text, the subject of that commit), `verdict`: `untested | works | works-with-changes | failed`, `verdictReason` (nullable text) and `measurements` (jsonb list of `{ name, designedMm, measuredMm, note }`; the difference is worked out when shown).
- Only the slice upload (`PUT /api/plates/:id/sliced-file`) makes versions. spooled works out the model fingerprint from the uploaded file itself (see `sliced_file.modelHash`), and no client sends one. A fingerprint other than the newest version's begins version `n + 1` with the upload's `commit` and `note`, printed or not. The same fingerprint files the slice under the newest version. A newest version with no fingerprint, such as one entered by hand, takes the first one it is given. A plate with no version gets version 1 from its first upload. A file with no readable model is refused with 415 `SlicedFileHasNoModel`. It runs under the queue lock, so two uploads at once get the numbers in turn. `ListPlateVersions` returns each version's `slices`, newest first, and a slice after the version's first is `settingsOnly`.
- The verdict belongs to the version, not to a print: a successful print can sit on a failed version. `SetPlateVersionVerdict` and `SetPlateVersionMeasurements` write them, and only the owner's verdict is to be written.
- Deleting a plate removes its versions, and a plate with prints is already refused.

### plate_version_print
- `printJobId` (primary key, cascades with the print), `plateVersionId`. A print joins one version. `RecordPrintJob` joins a print of a matched plate to the version its queue entry was pinned to, or else to the plate's newest version that existed when the print started, whatever the result. A print from before the plate's first version joins none, and a print of an unmatched plate joins none. A print started outside spooled whose saved file holds the model of a version joins that version and takes its plate (see `run_file.plateVersionId`). `MovePrintToVersion` moves a print to another version of the same plate and refuses a version of another plate with 409 `PrintOfAnotherPlate`. The move is not kept in a history yet.

### plate_version_picture
- `plateVersionId` (primary key, cascades with the version), `contentType` (`image/jpeg | image/png | image/webp`), `bytes`. At most one picture a version, at most 2 MB, put and removed through `PUT` and `DELETE /api/plate-versions/:id/picture` and read with `GET`, all needing the key. The owner uploads it, and nothing reads it from the printer. `ListPlateVersions` (`GET /api/plates/:id/versions`) returns `hasPicture`.

### print_job
- Gains `plateId` (nullable), set when the job took its outputs from a plate.

### Demand
- `product.stockTarget` (nullable int): how many to keep in stock. Set by `CreateProduct`, or later by `SetStockTarget` (`PUT /api/products/:sku/stock-target`).
- `sale_order.shipBy` (nullable date): the date the order must ship. The agent sets it from the order email. When it is missing, it is `orderedAt` plus `listing.shipWithinDays` (new nullable int on listing).
- An order read back carries the date in effect as `shipBy`: the stored date, or else the day of `orderedAt` in Japan plus the smallest `shipWithinDays` among the listings its items sold through, or null.
- Short of a product = `stockTarget` (0 when unset) − stock, floored at 0. Recording an order already takes its items out of stock with `sold` movements, so stock goes negative for items owed to buyers and paid orders are not counted again.

### queue_entry
- `id`, `plateId` (nullable), `label` (nullable; required when `plateId` is null, for a personal print outside fab), `minutes` (nullable; defaults to the plate's), `purpose` (as on print_job), `orderId` (nullable), `dueOn` (nullable date), `priority` (int, default 0, higher first), `status`: `queued | printing | done | cancelled`, `printJobId` (nullable), `pinnedVersionId` (nullable, the plate version the run prints: an older one the owner pinned, or the version given to `AddQueueEntry` as `versionId` by Print again; set null when the version goes), `notes` (nullable).
- One row per plate run. Five hotels to print are five rows.
- `dueOn` is the order's `shipBy` when `orderId` is set. It is read from the order each time and only while the order is `paid`, so a due date cannot be set on an order's entry.

### Behaviour
- `PlanQueue` adds queued entries for every product that is short, after counting the plates already queued. Entries for an open order carry its `orderId` and `dueOn`. Running it twice adds nothing the second time. Only entries with purpose `stock` count as supply. Parts of a set already printed count too. A retired product's stock target counts as 0, so only the items it owes to buyers (stock below 0) are planned. Items owed to buyers are assigned to the paid orders due last. It returns the added entries, and as `unplanned` the short products that no plate makes. For a product with alternative ways it plans one way: the way already under way (an unfinished set, meaning some plates of the set printed and others not, or a stock run queued on a plate of that way), otherwise the lowest way number. A way that only ran complete sets in the past is not under way. A run queued for an order counts toward that order whichever way it is on, but only as whole sets. For each other way where the owner queued a plate for an order, `PlanQueue` pools the printed parts that wait and the runs queued for any order, so no part counts for two orders. A set makes an item once every plate of it has a part. The missing plates are planned once, up to what the owed items need, and only then are the items shared out to the orders, the soonest due first. Other runs queued in another way do not count toward the chosen way. The estimated unit cost uses the lowest way; the actual unit cost is unchanged, since it works per job.
- `AddQueueEntry` adds one entry by hand, such as a personal print or a test coupon. `UpdateQueueEntry` changes priority, due date, status, notes or the checklist of the run. A plate that is not ready is refused, as [Ready to print](#n-ready-to-print) describes.
- `ListQueue` returns queued and printing entries in order: `dueOn` first, with no date last, then `priority`, then `createdAt`. Each entry carries `estimatedFinishAt`: now plus the minutes of every entry ahead of it and its own. An entry with `estimatedFinishAt` after its `dueOn` carries `late: true`. An entry with no minutes counts as 0 and carries `minutesUnknown: true`. A queued entry carries `version` (the version it will print, its `newestNumber`, and the `fingerprint` and `slicedAt` of the file a start sends) and `modelChanged` (a STEP file changed since the newest slice, for a run that follows the newest version).
- When a print job is recorded with a `plate` name that matches a queued or printing entry's plate, the entry of the run is the plate's `printing` entry, or else its first `queued` entry in queue order, whatever the outcome. A successful job makes the entry `done` with that `printJobId`, in the same transaction. A failed or cancelled job finishes no entry: the entry of the run is `queued`, with its checklist unticked. The printer listener therefore clears the queue without an agent.
- A job the printer reports takes the purpose of the entry of its run, and is `stock` when the run has no entry. A failed `personal` or `gift` run is therefore an own print, and never joins a product's failure share.
- A print job of any outcome that names no design takes the design of the plate its `plate` name matches, so failed and cancelled `stock` jobs from the printer add to that design's failure share.
- A successful print job recorded with no outputs and a `plate` name that matches a plate gets its outputs from that plate's `plate_output` rows, so printer-recorded stock jobs add `printed` stock movements. An empty list counts as no outputs. For a product made from several plates, the outputs are only the items this run completes, which may be none. A name that matches plates on more than one design is not matched without a `designSlug`, and a successful job gets `needsReview`.
- Unit cost splits the cost of a job that took its outputs from a plate across the plate's `plate_output` rows, so a run that completes no item still reaches the product's cost. A set that is partly printed raises the unit cost until the set is complete.
- `GET /api/queue/owed` (tool `ListOwedPrints`) lists the runs `PlanQueue` would add, with each run's order and due date, and the `unplanned` products, without adding anything. Tools: `CreatePlate`, `UpdatePlate`, `DeletePlate`, `ListPlates`, `PlanQueue`, `ListOwedPrints`, `AddQueueEntry`, `UpdateQueueEntry`, `ListQueue`, `SetStockTarget`. REST under `/api/plates` and `/api/queue`.

## G. Slots from the AMS report

Built alongside F. Most spools are not Bambu's, so the AMS cannot read them. The printer still reports, per tray, the material, colour and filament preset the user picked when loading it. spooled uses those to put the right spool in the slot without `LoadSpool`, and asks when it cannot tell.

### printer_slot change
- Add `reportedMaterial` (nullable text, the report's `tray_type`), `reportedColourHex` (nullable, `#rrggbb` from `tray_color`), `reportedPresetId` (nullable, `tray_info_idx`), `reportedAt` (nullable), `assignment`: `manual | auto | asked` (default `manual`), `candidateSpoolIds` (uuid array, empty unless `asked`), `emptySince` (nullable, when the slot first looked empty while it still holds a spool).
- Every tray the report lists gets a slot, including an AMS HT, named the way part E names slots. AMS HT unit 128 is `amsht1-1`, up to `amsht8-1`. Holder 255 is `external`, and the second holder 254 on a two-nozzle printer is `external2`.
- `reportedMaterial` is empty text for a tray that holds a spool nobody has named on the printer, and null for an empty tray.
- `reportedColourHex` is null when `tray_color` has an alpha of zero.

### tray_profile
- `id`, `presetId` (nullable), `material`, `colourHex`, `filamentId`. Unique `(presetId, material, colourHex)`.
- A profile records that a reported tray means that filament. `LoadSpool` on a slot whose tray has been reported saves or updates the profile for that tray's values, so the user answers once per filament.

### Behaviour
- The listener compares each tray in a report with the stored slot. A tray that reports empty starts a wait, and the slot releases its spool only after the wait (see below). A tray whose material, colour or preset changed starts the match below. A report that repeats the stored values changes nothing, so a restart never undoes a manual choice.
- The first report of a slot that already holds a spool records the values and keeps the spool, unless the tray is empty.
- A clear presence bit (`tray_exist_bits`) makes an AMS tray empty. A partial report changes only the fields it carries. An AMS section whose presence bits are all clear while `power_on_flag` is false is ignored, because a printer shutting down can send it.
- Match:
  1. A reported preset id that equals a filament's `studioId` gives that filament, because the owner set the slot to the Studio filament spooled defines.
  2. Otherwise, a tray profile for the reported values gives the filament.
  3. Otherwise, filaments of the reported material are candidates. The presets `GFS00`, `GFS02` and `GFS05` map to `PLA_SUPPORT`, `TPU-AMS` to `TPU`, and a type ending in `-S` to `<type>_SUPPORT`, such as `PLA-S` to `PLA_SUPPORT`. Every other type is the material itself, trimmed and capitalised, such as `PETG-CF`. A type that does not fit the material pattern maps to `OTHER`. With no filament of that material, the filaments recorded as `OTHER` are the candidates. One filament is chosen when its `colourHex` is nearest the reported colour, with CIELAB ΔE76 under 20 and at least 10 nearer than the next filament. Otherwise there is no filament.
  4. Spools of that filament that are not in another slot, `open` before `sealed`: one open spool is chosen; with no open spool, the oldest sealed one by `purchasedOn` is chosen. Choosing a spool never changes its status; recording a job opens it as before.
- A chosen spool sets the slot with `assignment: auto`. No filament, or more than one open spool, leaves the spool empty with `assignment: asked` and the candidates listed, and `ListSlots` shows them for an agent or the frontend to ask the user. With more than one open spool the candidates are those spools. With no filament they are the free spools of the reported material. A filament with no free spool leaves the list empty.
- Wait before a release: a slot that holds a spool and reports empty keeps the spool and stores `emptySince`. The wait is 2 minutes of reports. A silence of more than 30 s (a lost connection, a restart) starts the wait again, because no report is not proof that a slot is empty, and `updatedAt` is touched at most every 5 s to record when the slot was last heard from. The slot keeps the last reported values, so the same filament coming back ends the wait and changes nothing. A different filament matches at once, as before. `LoadSpool` and unloading clear `emptySince`. A print is charged to the spool the slot held when the print started, so a gap does not move a charge.
- A job that prints from a slot with `assignment: asked` is recorded with `needsReview`, as part E does for an empty slot.
- Mismatch: a slot that holds a spool, has a report and is not waiting is compared with the spool's filament. The materials are compared first, where a filament recorded as `OTHER` stands in for any material, then the colours, which differ when CIELAB ΔE76 is 40 or more. `GET /api/slot-mismatches` lists the slots that differ, each with the reason (`material` or `colour`), what the printer reports and what the spool is recorded as. Nothing is saved, and nothing is sent to the printer.
- `ListSlots` returns the reported values, the assignment and the candidates. `LoadSpool` sets `assignment: manual`.

## H. Live printer status and serving the frontend

### Live status
- The listener keeps the latest report in memory; nothing is stored.
- `GET /api/printer/status` and the tool `GetPrinterStatus` return `connected` (boolean), `state`: `offline | idle | printing | paused | finished | failed`, `plate` (nullable), `progressPercent` (nullable int), `remainingMinutes` (nullable int, the report's `mc_remaining_time`), `layer` and `totalLayers` (nullable ints), `startedAt` (nullable), `updatedAt` (nullable, when the last report arrived), `queueEntryId` (nullable, the printing queue entry whose plate matches), and `amsUnits`, one entry per AMS unit the printer has reported on this connection: `unit` (`ams1` to `ams4`, `amsht1` to `amsht8`), `humidityPercent` (nullable int, the percentage only), `dryPhase` (nullable: `off`, `checking`, `drying`, `cooling`, `stopping`, `error`, `heaterOutOfControl`), `dryMinutesLeft` (nullable int) and `dryTemperature` (nullable, the set temperature). A report that leaves a field out keeps the unit's earlier value. `amsUnits` is empty while `offline`, and a new connection starts it empty.
- With the printer variables unset, the state is `offline` and `connected` is false. The stdio MCP server runs no listener, so it always reads `offline`.
- `PREPARE`, `SLICING` and `RUNNING` read `printing`, `PAUSE` reads `paused`, and a cancelled print reads `failed`. A new connection reads `offline` with `connected` true until its first state report, and so does a `gcode_state` with no match.
- The print fields are null while `offline` or `idle`, and `finished` and `failed` keep them. `updatedAt` survives a lost connection.
- `startedAt` is null when the listener joined a print partway and the printer gives no start time, and after a dropped connection or a restart until a full report shows the same run.
- A print starting moves the first queued entry for its plate to `printing`, as section F's statuses allow.
- A print starts, for the queue, once the printer reports `RUNNING` or `PAUSE` with a plate name, because earlier reports can still carry the name of the print before. A plate that already has a `printing` entry keeps its queue as it is, so a restart moves nothing twice. A name that matches plates on more than one design moves nothing.
- `queueEntryId` is set only while the state is `printing` or `paused`.
- `slotLines` lists the [slot lines](#slot-lines) of the latest open running print, worked out from the slots as they are now, and is empty when nothing prints or the plate was not read.

### Drying and the last-dried date
- The listener follows each unit's phase from the reports it receives. A cycle is stamped when the unit returns to `off` after a cycle that counted. A cycle counts when its countdown reached 5 minutes or less while drying, or when it was seen from the start (the unit was seen `off` before it began) and ran for at least half of the longest countdown seen. A cycle first seen under way counts only by the first reason, because its start is unknown. A cycle that ends in `error` or `heaterOutOfControl` does not count.
- The stamp is the Japan date, written to `spool.lastDriedOn` of every spool that sits in a slot of that unit at the end of the cycle (`ams1-1` to `ams1-4` for `ams1`). A slot with no spool stamps nothing, and a spool moved during the cycle is stamped where it sits at the end.
- A new connection forgets every cycle that was under way, so a cycle whose end the listener did not see is never stamped. A failed write is logged, and the cycle is not stamped again.
- The humidity limit is read from the settings at most once a minute. No humidity history is stored.
- Starting and stopping a drying cycle is not built. It would go through Studio's Humidity popup on the Device tab, which is not recorded yet (see the spec).

### Slot lines
- A slot line compares the grams a filament of a plate needs with the grams recorded on the spool in a slot. It is derived on every read and stored nowhere. `_tag` is `Enough`, `Short`, `NoSpool`, `NoSlot` or `Unknown`. Only `Enough` is not a warning.
- For a queued plate, the slot that stands for a filament is the one holding it with the most grams left. `NoSlot` means no slot holds it. For a running print with a trusted plate, the slots are the trays the printer reported as used, and a used slot with no spool is `NoSpool`. A plate that was not read, or a distrusted one, gives `Unknown`.
- Grams under 0.1 are ignored, as when charging. An empty spool counts as 0 g. No margin is added to the plate's grams.
- The lines only warn. They are on `ListQueue` and `GetPrinterStatus` as `slotLines`, and they never change `readiness` or `readyToStart`.

### Serving the frontend
- In production the API serves `apps/web/dist` at `/` when the folder exists, with `index.html` for any path that is not `/api/*`, `/mcp` or a file. One origin, so no CORS.
- The built files and `index.html` answer `GET` and `HEAD` without a key. Any spelling of an `/api` or `/mcp` path still needs one.
- In development Vite proxies `/api` to the API.

## I. Workshop items

The inventory behind the Tools page. Expenses are receipts, and one receipt can hold many things, so the inventory is its own table. It carries no money and changes no cash total, yearly report or cost.

### workshop_item
- `id`, `kind`: `equipment | tool | supply`, `name`, `place` (nullable), `note` (nullable), `level`: `have | low | out` (null unless `kind` is `supply`, and never null for a supply), `expenseId` (nullable), timestamps.
- `name` is trimmed and unique regardless of case, across all kinds.
- `expenseId` is the receipt the item came from. Several items can share one. Deleting the expense sets it to null and keeps the item.

### Behaviour
- A supply created without a level starts at `have`. An item that becomes a supply starts at `have` unless a level is sent with the change. An item that stops being a supply loses its level.
- A level sent for equipment or a tool answers 400 `LevelRequiresSupply`. A name already taken answers 409 `DuplicateWorkshopItemName`. An unknown item or expense answers 404.
- Lists come in name order and can be narrowed by kind and level.
- A supply that changes to `low` or `out` puts itself on the shopping list, and one that changes to `have` drops its needed item. See part X.
- Tools: `ListWorkshopItems`, `CreateWorkshopItem`, `UpdateWorkshopItem`, `DeleteWorkshopItem`. REST under `/api/workshop-items`.

## H. Print purpose and own prints

The owner prints for the business and for themselves on one printer, and one design can be both sold and kept. The mark therefore sits on each print job, never on a design or a purchase.

### Purpose
- `stock`: made for the business to sell. Only a `stock` job adds items to stock and counts in unit cost.
- `personal`: something the owner keeps.
- `gift`: given away.
- `test`: a trial print for the business.
- [Part O](#o-correcting-a-print) says how `UpdatePrintJob` changes a recorded job.
- A change of `purpose` or `outcome` appends `printed` movements, in one transaction with the job's row locked, until the job's net `printed` movements equal its outputs when `stock` and zero otherwise. A change of purpose never changes spool grams.
- A change moves outputs between jobs only for a product made from several plates. Its items sit on the run that completed each set, counted over the runs for stock in the order they were recorded, and a change of result or purpose counts them again. A purpose change counts the run in or out of the stock count, so the run that holds the item can change. A run whose outputs change this way gets its own `printed` movements and its own history row.
- A job recorded before this rule keeps its movements until its purpose or result changes.

### Own prints
- `GET /api/reports/own-prints` and the tool `GetOwnPrints` count the `personal` and `gift` jobs of any outcome, all time or for one `year`, the year of `startedAt` in Japan.
- The report returns `filamentCostYen`, `grams` and `printCount`. The cost is each usage's grams at the price of its spool, summed exactly and rounded half up once to whole yen. Electricity is left out.
- The cash total and the year report ignore purpose. Own-print filament is inside their spool purchases.

## J. Design costs

`GET /api/designs/:slug/costs` and the tool `GetDesignCosts` price one design. `GET /api/design-costs` prices every design from one read of the books. Amounts are exact until the end and rounded half up once. An unknown amount is null, never 0.

- Estimated plate cost: each filament's grams at the price per gram of its most recently purchased spool, plus electricity for the plate's minutes. Without minutes, electricity is left out and `electricityIncluded` is false. The estimate is unknown with the gap `no_filaments` when the plate has no filaments, and `filament_never_bought` (with the keys in `neverBought`) when a filament has no spool.
- `allPlatesOnce`: one run of every plate. Unknown with the gap `no_plates` without plates, and when any plate is unknown.
- Estimated unit cost of a product: for every plate that lists the product, the plate's cost over the total quantity of the plate's outputs, summed over those plates. This is the split the actual unit cost uses. One unknown plate makes the unit cost unknown.
- Actual unit cost: `GetProductCost` over all time.
- Spent: the cost of every print job of the design, every outcome and purpose, in total and by purpose. `printsMissingRecords` counts the jobs without grams or without minutes, whose missing cost the total leaves out. The total is null when no job of the design has either.
- Per listing: price, the platform fee in force today in Japan, packaging, unit cost (`unitCostBasis` is `actual` when an actual cost exists, else `estimate`) and what is left. Any unknown piece makes `leftYen` null and names itself in `gaps`: `fee_rule`, `packaging` or `unit_cost`. A product without packaging lines has unknown packaging. Shipping is not included.

## K. Tasks
The only to-do list, shared by the owner and the agents. The owner ticks on a phone, agents read and tick over MCP.

### task
- `id`, `designId` (nullable FK design, null for a task of no design), `text` (1 to 1000 characters after trimming), `who`: `owner | agent`, `doneAt` (null while open), `waitingFor` (null, or 1 to 1000 characters after trimming: what the open task waits for, such as a delivery or another step), `position` (int, the order within the design, or among the tasks of no design), `createdAt`, `updatedAt`.
- The API writes `designSlug` and `designName` in place of `designId`.

### Rules
- `CreateTasks` takes a list and stores all of it or none. Each task goes last in its design, or before the task named in `beforeTaskId`, which must be of the same design. Several tasks before one task keep the order of the list.
- `CreateTasks` and `UpdateTask` take `waitingFor`. A null `waitingFor` in `UpdateTask` clears the wait, which puts the task back in the open list.
- `UpdateTask` changes text, `who`, design or place. A null `beforeTaskId` moves the task last. A task moved to another design goes last there unless `beforeTaskId` names a task of that design.
- A done task keeps its position, so a reopened task returns to its place. `CompleteTask` on a done task keeps the first `doneAt`.
- `ListTasks` returns everything in one answer, by design name with tasks of no design last, then by position. It filters by `designSlug`, `who` and `state`: `open` (not done and waiting for nothing, the default), `waiting` (not done and waiting), `done` or `all`.
- `DeleteTask` is for a task added by mistake. A finished task is marked done.
- HTTP: `GET` and `POST /api/tasks`, `PATCH` and `DELETE /api/tasks/:id`, `POST /api/tasks/:id/complete` and `POST /api/tasks/:id/reopen`.
- The migration turned each stored `nextStep` into the design's first task, for `owner`, and dropped the column.

## L. Nozzles and build plates
The printer is a Bambu Lab X2D with a left nozzle (direct drive), a right nozzle (bowden) and a removable build plate. Code and the API call the removable build plate a `bed`, because a `plate` is the layout of one print job. On screen it is "Build plate".

### nozzle
- `id`, `key` (unique slug, never changes), `name`, `diameterMm` (0.2, 0.4, 0.6 or 0.8), `flow`: `standard | high_flow | e3d_high_flow`, `material` (free text), `fits`: `left | right | either`, `serial` (nullable, unique), `workshopItemId` (nullable FK workshop_item), `notes` (nullable), `retiredAt` (nullable).

### bed
- `id`, `key` (unique slug, never changes), `name`, `bedType`, `reportedId` (nullable), `workshopItemId` (nullable FK workshop_item), `notes` (nullable), `retiredAt` (nullable).
- `bedType` is the exact `curr_bed_type` text of Bambu Studio: `Cool Plate`, `Engineering Plate`, `High Temp Plate`, `Textured PEI Plate`, `Supertack Plate` or `3D Effect Plate` (BambuStudio `b3a27f6`, `src/libslic3r/PrintConfig.cpp:2089-2106`). The X2D refuses `Cool Plate` and `3D Effect Plate` (`resources/profiles/BBL/machine/Bambu Lab X2D.json:16`).
- Two beds can hold the same `reportedId`. No published source says what a plate id stands for, or whether two build plates share one.
- A worn nozzle or bed is retired with `retiredAt` and never deleted. Retiring it empties the position it is in.

### fitted_nozzle and fitted_bed
- Three positions: `left-nozzle`, `right-nozzle` and `bed`. A position holds at most one item, and an item is in at most one position. `assignment`: `manual | auto | asked`, as on printer_slot. The reported values are stored beside each position.
- The report's `device.nozzle.info` names both nozzles: id 1 is the left nozzle and id 0 is the right nozzle (ha-bambulab `544f80b`, `pybambu/const.py:257-260`; BambuStudio `b3a27f6`, `resources/profiles/BBL/machine/fdm_bbl_3dp_002_common.json:272-275`). Ids from 16 up are rack nozzles and are ignored.
- A nozzle type code is `H`, a flow letter and two material digits (`src/slic3r/GUI/DeviceCore/DevNozzleSystem.cpp:853-868` and `:899-965`). `S`, `A` and `X` are standard flow, `H` and `E` high flow, `B` E3D high flow. `00` is stainless steel, `01` hardened steel, `05` tungsten carbide. Any other code stays as reported and fits nothing.
- `device.plate.cur_id` stays as reported, because neither source reads it.

### Behaviour
- A nozzle matches by its serial. Otherwise the only owned nozzle that fits the side and agrees with the reported diameter and flow is fitted. A bed matches only by `reportedId`. An empty serial or plate id matches nothing. Several candidates ask the owner.
- A manual choice stays until a report contradicts it. One item that agrees then replaces it, several ask, and with none the choice stays and is shown as `contradicted` with its `mismatches`. A report that repeats the stored values changes nothing.
- Nobody types a serial or plate id in the app. When a run whose start spooled saw reaches its first layer, spooled saves each reported code on the item in its position, if the owner chose the item (`manual`) and the item has none. The run's print job names an item linked this way. Choosing an item saves nothing. A run joined partway, or one that ends before its first layer, saves nothing. After a dropped connection or a restart a run saves nothing until a full report proves it the same print, as [Grams from the plate](#grams-from-the-plate) requires.
- A saved code is never replaced. A serial is saved only when no nozzle holds it, retired ones included, and the report does not contradict the nozzle. A plate id is saved even when another bed holds it, and a later report that finds both beds asks the owner.
- spooled waits for the first layer because the X2D identifies the build plate in its start G-code (BambuStudio `cf1945f`, `resources/profiles/BBL/machine/Bambu Lab X2D 0.4 nozzle template machine_start_gcode.json`; stage `identifying_build_plate_type`, ha-bambulab `e1696e7`, `pybambu/const.py:109`). No published source says when the reported plate id changes.
- A print job records `leftNozzleId`, `rightNozzleId` and `bedId` as they were when the run started, null when unknown or contradicted. Only an item linked at the first layer fills a null. `RecordPrintJob` and `UpdatePrintJob` set them by key.
- A queued entry carries `setupChanges`: what to change before its plate prints. Each nozzle side whose diameter differs from the plate's is listed, and the bed when its type differs. An unknown or contradicted position gives no change here, and leaves the `setup` check of [Ready to print](#n-ready-to-print) unknown.
- A queued entry carries `filamentWarnings`: the filaments of its plate that have no limits, or are not tested on what is fitted. The nozzle a filament prints from is named when it is not tested there. A filament whose `position` is unknown names each known nozzle on which it is not tested. An unknown or contradicted nozzle or build plate gives no test warning.
- Tools: `ListNozzles`, `CreateNozzle`, `UpdateNozzle`, `ListBeds`, `CreateBed`, `UpdateBed`, `GetFitted`, `SetFitted`. REST under `/api/nozzles`, `/api/beds` and `/api/fitted`; `PUT /api/fitted/:position` takes `{ key }` and a null `key` empties the position.

## M. Listing texts, images, shop rules and sizes
Each listing holds what its shop's form takes. A draft's texts change no cost, report or reminder.

### listing
- Content fields, all nullable: `title` (one line), `description`, `category`, `material`, `colour`, `dispatchNote`. `tags` is an ordered list without repeats, empty by default.
- `shopText` (nullable json) and `shopTextAt`: the texts the shop shows, with the sizes filled in. Going live writes them. A listing that was live before this part has none, and counts as showing nothing.

### listing_image
- `id`, `listingId` (cascade delete), `position`, `job` (what the image is for), `kind`: `render | photo | drawing | card`, `note` (nullable), `fileId` (nullable FK listing_file). An image without a file is not made yet.

### listing_file
- `id`, `productId`, `contentType`: `image/jpeg | image/png | image/webp`, `bytes` (at most 5 MiB), `byteCount`, `sha256`. `(productId, sha256)` is unique, so listings of one product share a file and its bytes are stored once. A file that no image shows any more is deleted.
- The first bytes of the file decide `contentType`, never the type the client claims.

### platform_rule
- `platformId`, `rule`: `titleMax | titleShownFirst | tagMax | descriptionMax | imageMax`, `maximum`, `source` (required text). Primary key `(platformId, rule)`. The migration sets no rules. The API writes each rule as `{ limit, source }`, or null when it is not set.

### design_size
- `designId` (cascade delete), `key` (a letter, then letters, digits, `_` and `-`, such as `widthCm`), `value` (at most three decimals, not negative), `unit`, `position`. Primary key `(designId, key)`. `PUT` replaces the whole set.

### Behaviour
- A `{key}` in a title or description is a size of the design. A listing read back carries the texts as written and as `filled`. Every count is of the filled text.
- A character is a grapheme cluster (`Intl.Segmenter`), so an emoji or a combined mark counts as one.
- A listing carries its `findings` in words. A text, tag list or image list past a rule, and a key that the design has no size for, refuse going live. `titleShownFirst` is only a note. Saving a draft is never refused.
- Going live with such findings answers 422 `ListingNotReady` with the findings, and the whole change is undone.
- A live listing whose filled texts differ from `shopText` is `outOfDate`, and `outOfDateFields` names the fields. `MarkListingUpdated` writes the present texts as the shop's. It answers 409 `ListingNotLive` for any other status.
- Images reorder in one call that names every image of the listing once.
- `CopyListingContent`, and `copyFromListingId` on create, take the texts, tags and images of another listing of the same product. The copy shares the files.
- HTTP: `GET` and `POST /api/listings`, `GET` and `PATCH /api/listings/:id`, `POST /api/listings/:id/copy`, `POST /api/listings/:id/shop-updated`, `POST /api/listings/:id/images`, `PUT /api/listings/:id/images/order`, `PATCH` and `DELETE /api/listings/:id/images/:imageId`, `GET` and `PUT /api/listings/:id/images/:imageId/file`, `GET` and `PUT /api/designs/:slug/sizes`, `PATCH /api/platforms/:platform/rules`. Image bytes travel over HTTP only.
- Tools: `GetListing`, `CopyListingContent`, `MarkListingUpdated`, `AddListingImages`, `UpdateListingImage`, `ReorderListingImages`, `RemoveListingImage`, `SetPlatformRules`, `ListDesignSizes`, `SetDesignSizes`, besides those of part C.

## N. Ready to print
Every plate carries `readiness`: whether it can be printed now, and why not. Readiness is worked out on every read and never stored.

### The slice report
- `CreatePlate` and `UpdatePlate` take `slice: { current, changed }`. A current slice has an empty `changed`. A stale slice names what changed, such as `anchor.step`. Any other mix is refused. spooled stores the time it received the report as `checkedAt`. Omitting `slice` keeps the stored one. A plate reads `slice` as `{ current, changed, checkedAt }`, or null when never reported.
- Each filament line takes `temperatures: { nozzleMinC, nozzleMaxC, bedC }`, with `bedC` null for a filament that does not touch the bed. `temperatures` is null when unknown. The fab script reads them from the part's own plastic in the finished G-code: the purge tower's temperatures, such as the tower cooling `M620.15` of Bambu's change-filament G-code, are left out.
- Each filament line takes `position`: `left-nozzle` or `right-nozzle`, the nozzle it prints from, read from the slice's `filament_map`. `position` is null when unknown. A list of filaments replaces the whole list, temperatures and positions included.

### The checks
`readiness` is `{ ready, checks }`. Each check has a `kind`, a `state` (`pass | fail | unknown`) and a `detail` sentence unless it passes. `ready` is true when every check passes, so a check that cannot be known does not pass. A check with a known failure is `fail`, even when part of it is unknown.

| kind | passes when |
|---|---|
| `slice` | `slice.current` is true, and no filament of the plate changed in spooled after `checkedAt`. A later change makes the check unknown |
| `setup` | The nozzle size and bed type the plate was sliced for are known, both fitted nozzles and the build plate are known and not contradicted, and they match |
| `temperatures` | Each filament's temperatures are known and inside its limits. A filament without limits fails |
| `filament` | For each filament, one spool that is not empty holds at least the plate's grams |
| `tested` | Each filament has a passed current test on the nozzle it prints from on this plate, with the nozzle fitted there and the fitted build plate. A test on the other nozzle counts for nothing. An unknown `position`, or an unknown nozzle or build plate where the filament prints, makes the check unknown |
| `tasks` | No open task is needed before the plate |

A plate that lists no filament leaves `temperatures`, `filament` and `tested` unknown.

### Tasks needed before a print
- A task holds `neededBeforePlateIds`: plates of any design. `CreateTasks` takes the list, empty by default, and `UpdateTask` replaces it. A task reads back `neededBeforePlates`, each with `id`, `name` and `designSlug`. An unknown plate answers 404 `PlateNotFound`.
- Deleting a plate or a task drops the links. A done task blocks nothing, and reopening it blocks again. A waiting task is not done, so it blocks.

### task_needed_before_plate
- `taskId` and `plateId` (both cascade delete). Primary key `(taskId, plateId)`.

### Queue
- Every entry with a plate reads back `readiness`. A `test` entry leaves out the `tested` check, because a test print is how a filament gets tested. An entry without a plate reads null.
- `AddQueueEntry` refuses a plate that is not ready with 409 `PlateNotReady`, which carries the checks that did not pass, unless `printAnyway` is true. The entry stores `printAnyway`, and `UpdateQueueEntry` sets or clears it, such as on a run `PlanQueue` added.
- `PlanQueue` adds runs whether or not their plates are ready, so no order leaves the queue.
- Each entry holds the checklist of its own run: `plateWashed`, `rightPlateOn`, `levelingOn` and `firstLayerWatched`, false at first and set by `UpdateQueueEntry`. An entry that returns to `queued` after a failed run, or by hand, is unticked.
- `readyToStart` is true when the first three ticks are on, and the readiness is ready or `printAnyway` is set. An entry without a plate has nothing to check, so it needs only the three ticks. `firstLayerWatched` gates nothing.
- The printer's report waits for none of this. A print that starts is recorded as before, because spooled cannot stop a print started in Bambu Studio or on the printer.

## O. Correcting a print

`UpdatePrintJob` (`PATCH /api/print-jobs/:id`) changes a recorded job. An absent field keeps the stored value, and a null clears a field that can be empty. A job cannot be deleted.

### Who may change what
- Both callers, the REST API and the MCP tool, send the same fields: `purpose`, `notes`, `failureReason`, `leftNozzleKey`, `rightNozzleKey`, `bedKey`, `outcome`, `startedAt`, `finishedAt`, `minutes`, `filaments` (the whole list, each spool once, grams above 0), `changeSpoolWeights` and `needsReview`, which only takes `false`. Both share one schema, `UpdatePrintJobChanges`.
- `seenUpdatedAt` is required from both. A job that changed since is left alone.
- A change of grams clears `gramsEstimate`, whatever `changeSpoolWeights` says, because somebody entered the new grams. The history records the cleared mark.
- `minutes` is never worked out from the times. `failureReason` stays until a caller clears it. `reviewNote` stays when `needsReview` is cleared.

### Rules
- `seenUpdatedAt` is required: the `updatedAt` the caller read. A job that changed since answers 409 `PrintJobChanged` and nothing is written. Every write of a job moves `updatedAt` forward by at least one millisecond.
- A correction that changes nothing writes nothing and answers with a null `edit`.
- Changed times that put `finishedAt` before `startedAt` answer 422 `PrintEndsBeforeStart`.
- The job, its spool weights, its stock movements and its history row are written in one transaction. The queue lock comes first, then the job's row, then the rows of every spool the job used or now uses, in id order.
- Changed grams move the spool and the job's charge on that spool, as the next section describes.
- A job that stops being `success` loses its outputs, and the history keeps them. A job that becomes `success` again takes those outputs back. A job that was never `success` takes what its plate lists. Its plate is the one it points at, or else the one its plate name matches. With no such plate it has no outputs.
- A change of `outcome` or `purpose` on a run of a product made from several plates moves the items of the product between the runs of its set, and adds the notice `ItemsMoved` with the products. It answers 409 `SetResultLocked`, and nothing is written, when the run was recorded before the product had all its plates, because the run cannot belong to a set. `failed` and `cancelled` can still be exchanged.
- A change of `outcome` or `purpose` that would take a product's stock below zero answers 409 `StockAlreadyGone`, with the missing count of each product.
- The queue is never changed. A change of `outcome` gives the notice `QueueUnchanged` when the job may have moved a queue entry. A successful job did when an entry holds its `printJobId`. A failed or cancelled job may have when an entry of its plate existed before the job was recorded and no job recorded earlier had finished the entry. A job whose plate name matches no plate, or plates of several designs, gives no notice.
- Costs are worked out on every read, so they follow the correction.
- A repeated printer report of a stored `printerJobId` still changes nothing.

### Spool weights
A job's charge on a spool is the grams the job really took from it. The charge differs from the job's grams when the spool stopped at 0 or at full.

- With `changeSpoolWeights` true, which is the default on every request, the spool changes by the new grams minus the charge. The weight then stops at 0 and at the ceiling, and the charge moves by what was applied. A spool removed from the job has new grams of 0.
- With `changeSpoolWeights` false, the weight stays and the charge moves by the new grams minus the old grams. The charge can then be negative.
- The ceiling is the highest of `netGrams`, the current weight and the weight the job has found the spool at. A spool heavier than full can therefore get back what the job took.
- Changing grams and changing them back restores the weight, unless a weighing came in between.
- `AdjustSpool` with `remainingGrams` is a weighing. In the same transaction, every charge on the spool becomes the grams its job now records for the spool, or 0 when the job no longer uses it, and each ceiling becomes the higher of `netGrams` and the new weight. Later corrections therefore move the measured weight by the difference. A change of `status` or `notes` alone keeps the charges.
- Recording a job and correcting another job move a spool without weighing it, so they keep the charges of earlier jobs. Grams still held back at 0 or at full are settled by that job's next correction that moves the weight, which can then differ from the change in grams.
- A spool's `status` never changes. A deleted spool changes the job alone. A new spool that does not exist answers 404 `SpoolNotFound`.

### print_job_spool_charge
The charge of one job on one spool. Recording a job writes a row for each spool. A correction that changes grams replaces the row, and a weighing settles it. A row stays after its spool leaves the job.

- `printJobId` (FK print_job, cascade delete), `spoolId` (FK spool). Together they are the primary key.
- `takenGrams`, `ceilingGrams`.

A job recorded before the table existed has no row. Its charge counts as its grams.

### print_question
The question asked after a finished print: how did it come out. One row for each print the printer reported. A print recorded by hand or before the table has none.

- `printJobId` (primary key, FK print_job, cascade delete), `token` (text, unique, the proof in the alert link), `askedAt`.
- `answer` (nullable: `good | failed`), `answeredAt` (nullable), `answeredBy` (nullable, the name of the API key).
- Partial index on `askedAt` where `answeredAt` is null, for the open questions.

The token is stored here only. No print job, tool or list returns it, so an assistant cannot answer. The alert's subject also carries it, in `recorded.answerToken`.

An answer goes through the correction of a print, in one transaction with the row's lock: `good` sets the result to `success` and clears the failure reason, `failed` keeps a cancelled result and otherwise sets `failed`, with an optional failure reason. Stock and spool grams change only by the rules of that correction. A correction the rules refuse refuses the whole answer, and so does a print that changed after `seenUpdatedAt`. A hand edit of the result closes an open question the same way, in its transaction (the question's row is locked first, then the print's). The first answer stands: a token only ever gives the first answer, and a second answer without the replacement fails with the stored answer. A replacement carries no token and names the `answeredAt` the caller saw (`replaces`).

Endpoints: `GET /api/print-questions` (open questions, oldest first), `GET /api/print-jobs/:id/question`, `POST /api/print-jobs/:id/question/answer` with `answer`, `failureReason`, `token`, `replaces` and `seenUpdatedAt` (required, the print's `updatedAt` the caller showed). Errors: 403 wrong token, 404 no question, 409 already answered (with the answer), a print that changed since it was shown, or a refused correction, 422 the print would end before it starts.

### print_job_edit
One saved correction. Rows are only added.

- `id`, `printJobId` (FK print_job, cascade delete), `actor` (the name of the API key, `local` over stdio), `at`.
- `changes` (jsonb): one `{ field, from, to }` for each changed field. A `grams` change also names its `spoolId`, and null means the job did not use the spool. An `items` change lists the outputs before and after a change that crossed `success`.
- `spoolWeights` (jsonb): `{ spoolId, fromGrams, toGrams }` for each spool that moved.
- `stock` (jsonb): `{ productSku, quantity }` for each movement the correction added.
- `notices` (jsonb): what the correction did not do, or did only partly: `SpoolFloored`, `SpoolCappedAtFull`, `SpoolDeleted`, `SpoolWeightsKept`, `QueueUnchanged`, `ItemsMoved`, `ItemsUnknown`.

The response is the job with its new `edit`. `GET /api/print-jobs/:id/edits` lists a job's corrections, newest first. `GET /api/print-jobs/:id/spool-charges` lists the job's charges, which the app needs to show what a correction will do to each spool.

## P. Phone alerts

spooled sends a short message to each registered phone through [Web Push](specs/eyes/phone-alerts.md#as-built). Alerts are off unless `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are set: no alert is written, none is sent, and registering a phone answers 409 `AlertsNotSetUp`. Delivery sits behind the `AlertChannel` service, so another service can replace Web Push.

### alert
- `id`, `key` (text), `subject` (jsonb, the facts the message is written from), `createdAt`, `updatedAt`.
- `state` (`Waiting`, `Held`, `Sending`, `Sent`, `Summarised`, `NotSent`), `delivery` (jsonb, the state of the send to each phone), `dueAt` (nullable, when the sender looks at the row next).
- `closedAt` (nullable). `key` is unique among the rows where `closedAt` is null, so a thing is announced once, over restarts, reconnects and repeated reports.

### alert_phone
- `id`, `endpoint` (unique), `p256dh`, `auth`, `label`. Registering an endpoint again keeps its row and takes the new keys and label. The API never returns an endpoint or a key.

### Settings
The `setting` row with the key `alerts` holds one switch per event, and `quietHours` (a start and an end as `HH:mm` in Japan time, off by default). Every switch is on by default except `filamentShort`, `slotMismatch`, `amsHumidity` and `upkeepDue`, which are off. `humidityLimitPercent` (a whole number from 1 to 99, or null for no limit, which is the default) is the humidity above which an AMS counts as wet. A row stored before an event existed reads that event at its default.

### The alerts
| Event | Written | `key` |
|---|---|---|
| Print finished, failed or cancelled | In the transaction that stores the [print's end](#running-prints) | `end:` and the `printerJobId` |
| Printer stopped on a problem | When the printer is paused and lists an error code that is not 0 or a cancel code | `problem:` and the code. Closed when the printer lists no error, or another one |
| Printer lost during a print | After 5 minutes without a report while a running print is open | `lost:` and the first moment the print was seen. Never closed |
| Filament may run out | In the transaction that stores a running print for the first time, when a slot line is a warning (see [Slot lines](#slot-lines)). Off by default | `short:` and the `printerJobId` |
| Spool does not match its slot | After a tray report that changed a slot, when a mismatch (see [G](#g-slots-from-the-ams-report)) has no alert yet. Off by default | `mismatch:`, the slot, the spool's id and what the printer reported |
| AMS stays damp | When a unit that is not heating has read above `humidityLimitPercent` for 15 minutes. A unit that is checking, drying, cooling or stopping starts no wait and forgets the one it had. Off by default, and with no limit it never fires | `humidity:`, the unit and the moment it first read above the limit |
| Upkeep due | In the transaction that stores a reported print, for each [upkeep task](#s-upkeep) that print brought to its interval. Only when `upkeepDue` is on | `upkeep:`, the task id and the time it was last done, or created |
| Test | When the owner asks, for one phone | `test:` and the alert's id |
| Quiet hours summary | When quiet hours end and alerts are held | `summary:` and the alert's id |

- An end that nobody saw gives no alert. An end reported late gives one marked "reported late", unless the print was last heard of more than 6 hours earlier.
- An end alert waits up to 30 s for the job to be recorded. The settlement transaction adds the job's page and grams to the message and lets it go at once.
- The message holds the plate name, minutes, progress, grams or the printer's error code. It holds no access code, serial number, key or customer detail.

### Sending
- A sender looks every 2 s, outside every transaction that records a print. An attempt is given 10 s.
- A failed attempt is tried again after 10 s, 30 s, 1 min and then every 2 min, until 15 minutes after the alert was ready. A refusal that cannot change is not tried again.
- A phone the push service no longer knows (404 or 410) is deleted.
- In quiet hours nothing is sent except a test. Held alerts go out as one summary when quiet hours end.
- A push endpoint must be `https` with a public name and no port. The address the name resolves to is checked as the connection is made, a private one is refused, and no redirect is followed.

### Routes
`GET /api/alerts` (the public key, the settings, the phones and the latest 30 alerts), `PATCH /api/alerts/settings`, `POST /api/alerts/phones`, `DELETE /api/alerts/phones/:id` and `POST /api/alerts/phones/:id/test`. No MCP tool reads or changes alerts.

## W. Events, actions and kept sliced files

### sliced_file
- `id`, `fingerprint` (unique), `modelHash` (nullable), `filename` (the name of the first upload), `sizeBytes`, `bytes` (the file, kept in the row like a design picture) and `storedAt`.
- The fingerprint is a sha256 over the plate G-code entries of the 3MF (`Metadata/plate_N.gcode`, sorted by name), so the same layers in another wrapper are one copy. A file with no such entry is refused.
- `modelHash` is the model fingerprint: a sha256 over the objects on the 3MF's build plate. Each object is the sha256 of its mesh (every vertex as a number, then every triangle), or of its parts, each with its component transform, sorted. The objects are sorted and counted once. Build item transforms are left out, so moving or turning a part on the plate in Studio keeps the fingerprint, and more copies of a part keep it too. A rotation fab bakes into the mesh (`rotate` in `plates.toml`) changes it, because the orientation changes the print. Two slices of the same STEP through fab gave byte-identical meshes on 2026-12-06. Null for a loose file whose model could not be read.
- At every start, before the server takes requests, spooled fills `modelHash` for each file that lacks one, and gives each version that has a file the fingerprint of its newest file. It replaces the STEP hashes fab sent before 6 December 2026. Nothing is deleted.
- A file is at most 50 MB.

### plate_sliced_file
- `plateId` (deleted with the plate), `plateVersionId` (not null since 6 December 2026, deleted with the version: no plate file is without a version), `slicedFileId` and `storedAt`. One row for each upload, so a slice that comes back later is the latest again. The migration of 5 December 2026 filed every older row under the version newest when it was stored, or the plate's first version, and gave a plate with slices and no version its version 1.

### run_file
- `firstSeenAt` (primary key, the run), `slicedFileId` (nullable), `plateVersionId` (nullable, set null when the version goes), `filaments`, `seconds`, `attempts` and `failure`. The file of a run started outside spooled, downloaded once from the printer's cloud link while the run prints.
- When the file's `modelHash` is a version's, the newest such version of any plate gets the file as one of its slices (a settings change when its G-code is new), and the run's print joins that version. Otherwise the file stays with the print alone. A loose file never begins a version: only the upload does.

### print_job
- `startedOutside` (bool): true for a print the printer reported that no start in spooled sent. The migration of 6 December 2026 set it for the prints flagged "Printed outside spooled". A print reads it back with `outsideStart`: `from-version` when it joined a version, `not-from-plate` when its file was kept but its model is on no version, `no-file` when no file was kept, null for a print spooled started.
- `slicedFileId` (nullable). Set when the print is recorded, to the latest file its plate had at the print's start, found by the plate name and the design. A print of a run pinned to an older version is linked instead to that version's newest file at the print's start. A print whose plate had no file keeps it null, and a file uploaded later is not linked back.

### print_event
- `id`, `kind` (`print_started` or `print_ended`), `key` (unique), `printerJobId` (nullable), `printJobId` (nullable), `plateName` (nullable) and `occurredAt`. An event is never changed.
- The key is the kind and the moment the listener first saw the print, so a report that repeats saves one event.
- A start is saved in the transaction that marks `running_print.queueStarted`, and an end in the transaction that settles the print. The column keeps its name and now means "the start event is saved".

### action
- `id`, `eventId` (deleted with the event), `kind` (`move_queue_entry`), `state` (`waiting`, `running`, `trying_again`, `done`, `gave_up`, `too_late` or `cancelled`), `subject`, `attempts`, `nextAttemptAt`, `lockedUntil`, `lastError`, `result`, `createdAt` and `updatedAt`.
- A print start with a plate name leads to one `move_queue_entry` with the plate name as its subject. A print end leads to no action yet.

### Running actions
- The runner looks every 2 s, outside every transaction that records a print, and takes up to 10 actions that are due. The claim uses `FOR UPDATE SKIP LOCKED`, locks the action for 120 s and counts the attempt as it starts, so a server that stops mid-action leaves a lock that runs out and another attempt then takes it.
- A failed attempt waits 10 s, 30 s, 1 min, 2 min, 5 min, 5 min, 10 min, 15 min and 20 min, and then the action gives up. The waits are those of settling a print.
- A cancelled action that still succeeds ends as done, because the work was done. One that fails stays cancelled.
- Before an action runs, it ends as `too_late` when its print is no longer on the printer: the end event is saved, or no unended `running_print` is left for the print. The same check runs after Try again, so a late attempt never moves the queue entry of a later print. The Needs you panel lists `gave_up` only.
- `move_queue_entry` is safe to repeat: an entry that is already printing for the plate is left as it is.

### Routes and tools
- `PUT /api/plates/:id/sliced-file?filename=` takes the raw file (413 over the limit, 415 for a file that is not a sliced 3MF) and answers with the stored file and whether it was already there. `GET /api/plates/:id/sliced-files` lists a plate's files, the latest first. `GET /api/sliced-files/:id` downloads one. `GET /api/print-jobs/:id/sliced-file` answers the file of a print, or null.
- `GET /api/actions?states=` lists actions, the latest first. `POST /api/actions/:id/retry` reopens a `gave_up` or `too_late` action with no attempts. `POST /api/actions/:id/skip` cancels an action that has not ended or has given up. `GET /api/print-jobs/:id/events` lists the events of a print, oldest first.
- The tools `ListPlateSlicedFiles`, `ListActions` and `ListPrintEvents` only read. No tool changes an action or returns a file.
- Nothing connects to the printer for any of this.

## Q. Spool upkeep

Colour names, spool search and the reorder forecast store nothing about spools. The only stored part is the reorder settings.

### Colour names
`GET /api/colour-names` answers one English name for each filament that has a colour, and one for each printer slot. The name of a filament is the nearest of 27 plain colour words by colour distance (`deltaE76`), with " with flecks" added when the filament has a speckle colour. A slot with a chosen spool has no name. A slot without one is named "like" and the name of the owner's nearest filament when one is near enough by the slot-matching threshold, otherwise "about" and a colour word. A slot that reports no colour has no name. Names are worked out when asked and stored nowhere.

### Spool search
`ListSpools` (`GET /api/spools?search=` and the MCP tool) takes `search`, words such as `elegoo petg` or `slot 2`. A spool matches when every word is found in its filament key, name, brand or material, its colour word, its shop, its notes or the name of the slot it sits in. Case, full-width letters and hiragana against katakana make no difference, and words past the tenth are ignored. The filters `status` and `filamentKey` still apply first, and empty spools are listed, because the shelf hides them in the browser.

### Reorder forecast
`GET /api/reorder` and the tool `GetReorderForecast` answer the settings, one row per watched filament that has stock and some use or queue need, most urgent first, and the filaments that are not watched. A row holds `stockGrams`, `gramsPerDay`, `daysLeft`, `reorderBy` (a Japan date), `queueNeedGrams`, `queueShortGrams` and a `state`.

- **Window and rate.** The last 90 days of recorded prints of any outcome and purpose. The rate is the grams used over the days from the first day of use in the window to today. Fewer than two days with use gives no rate.
- **Stock.** Remaining grams of every spool that is not empty.
- **Reorder point.** Rate times `deliveryDays`, plus `marginDays` of use. `reorderBy` is the day the stock reaches it.
- **State.** `outSoon` when the days left are no more than `deliveryDays`, `low` when the stock is at or below the reorder point or the queued runs need more than the stock, `noForecast` with no rate and no queue shortfall, otherwise `ok`.
- **Queue need.** The grams the plates of `queued` entries need of the filament, from the plates' estimates.

The settings are the `setting` row with the key `reorder`: `deliveryDays` (default 5), `marginDays` (default 14) and `unwatched`, the filament keys left off the forecast. `PATCH /api/reorder/settings` and the tool `UpdateReorderSettings` change the days, add keys with `stopWatching` and remove them with `startWatching`. A key in both lists is watched. Nothing orders filament.

## R. Print statistics

`GET /api/reports/print-statistics` and the tool `GetPrintStatistics` count the recorded prints, all time or for one `year`, the year of `startedAt` in Japan. Nothing is stored. Every figure is worked out from the recorded prints when asked.

- A run counts as `stock` when its purpose is `stock` and it is not flagged for review. Every other run is listed apart, under `review` first (a run flagged for review, whatever its purpose), then `test`, `personal` or `gift`. Apart groups never add to the stock figures.
- A group holds `runs`, `completed`, `failed`, `cancelled`, `minutes` and `grams`. Cancelled runs stay out of `successRatePercent`, which is completed divided by completed plus failed, rounded to one decimal. It is null when no run completed or failed.
- `runsWithoutMinutes` and `runsWithoutGrams` count the runs that lack the figure, so a reader can tell that the minutes or grams are at least what is shown. Grams are summed exactly.
- The report lists the stock figures by month (newest first), by design (most runs first, a run of no design under a null slug) and the grams per filament (most grams first). No money figure is part of it.

## S. Upkeep

Reminders from print hours. A reminder never acts on the printer.

### upkeep_task
`id`, `name`, `note`, `owner_kind` (`printer`, `nozzle` or `bed`), `nozzle_id` or `bed_id` (exactly the one the owner kind names), `interval_hours` and `interval_source`, and the timestamps. A task with an interval must have a source, and a task without one is only a reminder. spooled ships no task and no interval.

### upkeep_log
`id`, `task_id` (null once the task is deleted), `task_name` and `owner_name` as they were, `done_at`, `minutes_at_done`, `comment` and `done_by` (`owner` or an assistant's name). A log row is never changed. The owner may delete one.

### Counting
- Hours are the `minutes` of recorded runs. A failed or cancelled run counts, because the machine moved. A run with no minutes counts for nothing and is counted in `runsWithoutMinutes`.
- The printer counts every run plus its baseline. The baseline is stored as `printerBaselineMinutes` in the `setting` table, set in whole hours by `PUT /api/upkeep/printer-baseline`.
- A nozzle counts every run that had it fitted on either side, and a build plate every run that had it fitted. A run that did not record the item counts for the printer only. A swap splits the hours, because each item keeps the runs it was fitted for.
- Marking a task done writes a log row holding the owner's minutes at that moment. The task's hours are the owner's minutes now minus the minutes of its newest log row, never below zero. Deleting that row returns the task to the row before.
- A task is `due` when its hours reach `interval_hours` times 60 minutes, `ok` before, and `noInterval` without an interval. A task never turns due without an interval.
- Nothing is kept in memory, so a restart changes no hours.

### Alert
A reported print that is stored brings its alert in the same transaction. A task alerts when the print took it from below its interval to at or above it. A task that was already due stays quiet, and a print on another nozzle or build plate does not count for a task of this one. Jobs entered by hand do not alert.

### Routes
`GET /api/upkeep`, `POST /api/upkeep/tasks`, `DELETE /api/upkeep/tasks/:id`, `POST /api/upkeep/tasks/:id/done` (an optional comment), `DELETE /api/upkeep/log/:id` and `PUT /api/upkeep/printer-baseline`. The tools `GetUpkeep`, `CreateUpkeepTask` and `MarkUpkeepDone` serve the assistants. `MarkUpkeepDone` requires a comment and the assistant's name.

## T. Who wrote what

### agent_write
- `id`, `actor` (the name of the API key, never the key), `tool`, `subjectKind` and `subjectRef` (both set or both null), `at`.
- One row per successful MCP call of a tool that is not read-only, written by a global MCP middleware after the call. A call the tool refused or that failed writes no row, and a row that cannot be saved is logged and does not fail the call.
- The subject is read from the call's arguments by one pure function. A named field wins first (`printJobId`, `listingId`, `orderId`, `plateId`, `spoolId`, `taskId`, `workshopItemId`, `expenseId`, `productSku`, `designSlug`, `filamentKey`, then a record's own `sku` or `slug`). A bare `id` takes its kind from the tool's name. A call that names no record has no subject, such as a create that sends no slug.
- Only MCP writes are kept. A change made in the app or through the REST API has no row.

### Routes
`GET /api/assistants` (each key that wrote, with its count and last time, most recent first) and `GET /api/agent-writes` (newest 100, filtered by `actor` or by `subjectKind` with `subjectRef`).

## U. Competitor snapshots

### competitor_snapshot
- `id`, `listingId` (our listing the competitor is compared with), `shopName`, `url`, `title`, `priceYen`, `imageUrls` (addresses only, spooled stores no image), `takenAt` (when the page looked like this, default now), `note`, `savedBy` (the key name).
- Snapshots with the same `url` under one listing are one competitor listing's history. A snapshot is never changed. The owner can delete one saved by mistake.
- spooled never opens a marketplace page. An assistant reads the page and sends what it showed, or the owner pastes it into the form.

### Routes and tools
`GET` and `POST /api/listings/:listingId/competitors`, `DELETE /api/competitors/:id`. MCP: `SaveCompetitorSnapshot` and `ListCompetitorSnapshots`. Deleting is not an MCP tool.

## V. Photos of a print

A recorded print holds up to 10 photos. The owner adds them from the phone. The bytes live in Postgres like a design picture, because the app has no other place for files.

### print_photo
- `id`, `printJobId` (deleting the print deletes its photos), `contentType` (`image/jpeg | image/png | image/webp`), `bytes`, `byteCount`, `createdAt`, `updatedAt`. An index on `(printJobId, createdAt)`.
- The photos of a print are listed oldest first, so the newest comes last. A photo is never replaced. A removed photo is deleted for good.

### Rules
- The server reads the type from the first bytes of the file, never from the type the request names. A file that is not a JPEG, PNG or WebP answers 415 `UnsupportedPicture`. A file over 2 MB answers 413 `PictureTooLarge`. Nothing is stored in either case.
- The 11th photo answers 409 `TooManyPrintPhotos`. The count and the insert run in one transaction under an advisory lock for the print, so phones that add at the same moment cannot pass 10.
- Two uploads of the same file store two photos.
- The browser redraws every photo before sending, whatever its size, which drops the location and camera details. Longest edge 1600 px, JPEG.
- The assistants cannot add, view or remove photos. `CountPrintPhotos` reads how many photos a print has.

### Routes
`GET /api/print-jobs/:id/photos` (id, type, size and time of each), `POST /api/print-jobs/:id/photos` (the image bytes as the body, answers 201 with the stored photo), `GET /api/print-jobs/:id/photos/:photoId` (the bytes, `nosniff`), `DELETE /api/print-jobs/:id/photos/:photoId` (204) and `GET /api/print-photo-counts` (the count for each print that has photos, which the print list reads).

## X. Shopping list

What the owner should buy, written by any assistant or the owner. How it behaves is in [the shopping list](specs/records/shopping-list.md).

### shopping_item
- `id`, `name`, `count` (above 0), `reason` (nullable), `where_to_buy` (nullable, free text), `link` (nullable), `designId` (nullable, set to null when the design is deleted), `workshopItemId` (nullable, the supply that put it there, set to null when the supply is deleted), `supplyLevelBefore` (nullable, the supply's level before Bought set it to `have`), `addedBy` (the API key's name), `state`: `needed | bought | dropped`, `settledAt` (null exactly while needed), `expenseId` (nullable, the expense a price on Bought recorded, set to null when the expense is deleted), timestamps.
- One needed item per name: a unique index on the trimmed lowercase name where `state = 'needed'`. Bought and dropped items of the same name are kept.
- The API answers with the design's slug and name in place of its id.

### Behaviour
- Adding a name already needed adds the count and any new reason to that item, in one transaction. An add that loses the race to the unique index runs once more and adds to the winner.
- Bought takes an optional price, category (supplies) and day (today in Japan). With a price it inserts an expense with the item's name and count as the description and its where as the vendor.
- Putting an item back (`state: needed`) clears `settledAt`, deletes the expense of its price, and sets its supply from `have` back to the level it had before the purchase, which `supplyLevelBefore` keeps (`low` when none was kept).
- Bought sets the item's supply to `have`.
- Needed items list in where order, items with no where last. Recent lists the items settled in the last 14 days, newest first.
- Errors: 404 `ShoppingItemNotFound`, 409 `ShoppingItemAlreadyNeeded`, 409 `ShoppingItemSettled`, 404 `DesignNotFound`.
- Tools: `AddShoppingItem`, `ListShoppingList`, `UpdateShoppingItem`, `MarkBought`, `DropShoppingItem`. REST: `GET` and `POST /api/shopping`, `PATCH /api/shopping/:id`, `POST /api/shopping/:id/bought`, `POST /api/shopping/:id/dropped`.
