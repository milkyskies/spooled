# Spooled phase 1 data model

Spooled records a one-person 3D print business in Japan. Phase 1 covers the catalogue, filament spools and print jobs. Later phases add listings, orders, stock and expenses, so keep table and use-case names generic enough to grow.

## Conventions

- Ids: uuid v7 strings from the existing `IdGenerator` service.
- Money: integer yen (`priceYen`). Yen has no smaller unit, so never use floats for money.
- Grams: `numeric(10, 2)` in Postgres, read and written as a JavaScript number with two decimals. Slicers report grams like 12.34.
- Dates with no time (a purchase date): `date` column, `YYYY-MM-DD` string in the domain.
- Moments: `timestamp with time zone` in Postgres, `Date` (`Schema.Date`) in the domain.
- Every table has `createdAt` and `updatedAt`.
- Status fields are Postgres text with a check constraint, modelled as a `Schema.Literals` union in the domain.

## Tables

### design
One printable design. `slug` matches the folder name `projects/<slug>/` in the separate `fab` repository, such as `shrimp-hotel`.

- `id`, `slug` (unique), `name`, `status`: `idea | drafting | modelled | printed | selling | retired`, `notes` (nullable).
- On update, an omitted `notes` keeps its value and `null` clears it.
- The next step of a design is its first open task that waits for nothing (part K of `data-model-phase-2.md`). A design read back carries `openTaskCount`, which leaves waiting tasks out, and `firstOpenTask` (`id`, `text` and `who`, or null).
- `UpdateDesign` and `PATCH /api/designs/:slug` also take `newSlug`. The rename changes the one `slug` column and nothing else, because plates, tasks, prints, listings and queue entries point at the design by `id`. The old slug is kept in `design_slug_alias` (`slug` primary key, `designId` FK design, cascade delete), and every lookup by slug finds the design through it, so a report from fab that still sends the old slug lands. A slug never means two designs: a slug another design holds or has retired answers 409 `DuplicateDesignSlug`, on create and on rename. A design can take back its own old slug, which ends that alias. The agent write log moves with the design: its rows for the old slug are rewritten to the new one. The fab folder `projects/<slug>/` must be renamed by hand to match.
- Nothing marks a design as sold or as the owner's own. A design that sells has products.
- CAD files, drafts and measurements stay out of spooled.

### design_picture
One picture per design, in its own table so that reading designs never loads the bytes.

- `designId` (primary key, FK design), `contentType`: `image/jpeg | image/png | image/webp`, `bytes` (at most 2 MiB), `updatedAt`.
- The first bytes of the file decide `contentType`, never the type the client claims.
- A design read back carries the picture's `updatedAt` as `pictureUpdatedAt`, or null without a picture.
- `PUT`, `GET` and `DELETE /api/designs/:slug/picture`. A larger file answers 413 `PictureTooLarge`, any other kind of file 415 `UnsupportedPicture`, and a design without a picture 404 `DesignPictureNotFound`. The MCP server has no picture tool.

### product
One sellable variant of a design: a colour, size or bundle.

- `id`, `designId` (FK design), `sku` (unique, such as `SHRIMP-HOTEL-MARBLE`), `name`, `variant` (nullable text, such as "marble grey"), `status`: `active | retired`.

- `UpdateProduct` and `PATCH /api/products/:sku` change `name`, `variant` (null removes it) and, with `newSku`, the SKU. Orders, stock, plates, listings and prints point at the product by `id`, so they follow. The old SKU is kept in `product_sku_alias` (`sku` primary key, `productId` FK product, cascade delete) and finds the product like the design's alias does. A SKU another product holds or has retired answers 409 `DuplicateProductSku`, on create and on rename. A product can take back its own old SKU. A listing on a shop keeps the old SKU in the shop until the owner changes it there.

### filament
A kind of filament, not a physical roll. Spooled owns every fact about a filament, and other tools read the facts from `GET /api/filaments`. `key` is the filament's lasting short name, lowercase with hyphens, such as `elegoo-rapid-petg-white`. Designs use the key to name a filament.

- `id`, `key` (unique), `studioId` (unique), `name`, `brand`, `material`, `colourHex` (nullable, `#rrggbb`), `diameterMm` (numeric, default 1.75), `speckleColourHex` (nullable, `#rrggbb`), `notes` (nullable), `nozzleSettings`, `bedSettings`.
- `material` is any plastic, written in capitals and matching `^[A-Z][A-Z0-9+-]*(_SUPPORT)?$`, such as `PETG`, `ASA`, `PA-CF` or `PLA_SUPPORT`. `OTHER` stands for a plastic with no name of its own. Create and update trim and capitalise what they receive.
- `nozzleSettings` is a list of `{ diameterMm, slicerPreset, nozzleTemperatureC | null, recipe }`, at most one per nozzle diameter (0.2, 0.4, 0.6, 0.8), stored in `filament_nozzle_setting`. `slicerPreset` is the Bambu Studio filament preset name, including the nozzle, such as `Generic PETG @BBL X2D 0.4 nozzle`. `nozzleTemperatureC` is 150 to 350.
- `recipe` holds the values of that nozzle size that differ from the slicer preset, each optional and stored as a nullable column of `filament_nozzle_setting`: `flowRatio` (0.5 to 1.5), `fanMinSpeedPercent` and `fanMaxSpeedPercent` (whole, 0 to 100, the lowest at most the highest), `overhangFanSpeedPercent` (whole, 0 to 100), `noFanFirstLayers` (whole, 0 to 20), `retractionLengthMm` (0 to 10) and `retractionSpeedMmPerS` (1 to 200). A missing value keeps the preset's. Create and update refuse a value outside its range. An entry sent without `recipe` sets none.
- `studioId` is the filament's identifier in Bambu Studio and on the AMS slot: `P` and the first seven hexadecimal digits of the md5 of the filament's `id`, the shape Studio gives its own user filaments. Create sets it, and nothing changes it, a rename included. A new filament whose identifier another filament already holds is refused with 409 `DuplicateStudioId`, naming both. The migration gave every existing filament its identifier the same way.
- `GET /api/filaments/studio` and the tool `ListStudioFilaments` list one Bambu Studio filament per filament and nozzle setting: `filamentKey`, `studioId`, `name` (the filament's name and the part of `slicerPreset` from its last ` @`, such as `PETG black @BBL X2D 0.4 nozzle`), `basePreset`, `diameterMm`, and `settings`, every value spooled sets under Studio's own setting names. A set nozzle temperature gives `nozzle_temperature` and `nozzle_temperature_initial_layer`. A usable build plate with a temperature gives its key and `_initial_layer`: `cool_plate_temp`, `eng_plate_temp`, `hot_plate_temp` or `textured_plate_temp`; Supertack and 3D Effect plates have no key fab knows. The recipe gives `filament_flow_ratio`, `fan_min_speed`, `fan_max_speed`, `overhang_fan_speed`, `close_fan_the_first_x_layers`, `filament_retraction_length` and `filament_retraction_speed`. fab writes the Studio import file from this list.
- `bedSettings` is a list of `{ bedType, usable, bedTemperatureC | null }`, at most one per build plate type, stored in `filament_bed_setting`. `usable: false` means the filament must not print on that build plate type. `bedTemperatureC` is 20 to 120. The build plate types are in part L of `data-model-phase-2.md`.
- On update, a list that is passed replaces the stored list, and an omitted list keeps it.
- `speckleColourHex` is the fleck colour of a flecked filament such as marble.
- Both temperatures are whole °C that replace the slicer preset's temperatures on every layer, the first included. A preset's temperature can fall outside the filament maker's range. `null` means the preset's own temperature is used.
- `limits` says what is safe for the filament, on any printer. It is null until someone sets it, stored in `filament_limits`. `nozzleMinC` and `nozzleMaxC` are whole, 150 to 350. `bedMinC` and `bedMaxC` are whole, 20 to 120. Each minimum is at most its maximum. `maxFlowMm3PerS` is above 0 and at most 60, or null when no source gives one. `basis` is `maker`, `other` (a database or a shop) or `owner` (the owner approved a range because no source gives one). `source` says where each number comes from.
- Create and update take the whole `limits` object. Update keeps it when omitted, and null clears it. A set `nozzleTemperatureC`, or a set `bedTemperatureC` of a usable build plate type, outside the limits is refused with both numbers, whichever side changes.
- `tests` lists the filament's test prints, newest first.
- `slicerPreset` and `notes` are free text and never blank. On update, an omitted optional field keeps its value and `null` clears it.
- The migration turned each stored preset into the 0.4 entry with its nozzle temperature, and each bed temperature into a usable `Textured PEI Plate` entry. A nozzle temperature without a preset became a sentence at the end of `notes`, because an entry needs a preset.

### filament_test
A test print says the settings work on this printer. Limits say what is safe.

- `filamentKey`, `position` (`left-nozzle | right-nozzle`), `nozzleKey`, `bedKey`, `testedAt` (default now), `passed`, `notes` (nullable), `printJobId` (nullable).
- `slicerPreset`, `nozzleTemperatureC` and `bedTemperatureC` are the server's copy of the settings it was printed with, for that nozzle's diameter and that build plate's type. A build plate type with no entry in `bedSettings` copies null.
- `current` is computed: true while the filament's settings for that diameter and build plate type still equal the copy. Changing them back makes the test current again.
- A filament is tested on a position, nozzle and build plate when its newest current test there passed. A newer current failure makes it untested there. An outdated failure counts for nothing.
- A test needs an owned nozzle and build plate that exist and fit, and a filament with settings for that diameter that may print on that build plate type. A retired nozzle or build plate keeps its tests and takes no new ones.
- A correction changes `testedAt`, `passed`, `notes` and `printJobId`. The copied settings belong to the filament, position, nozzle and build plate, so a test with a wrong one is deleted and recorded again. Delete is for a test recorded by mistake.

### spool
One physical roll bought from a shop.

- `id`, `filamentId` (FK filament), `shop` (such as "Amazon"), `purchasedOn` (date), `priceYen` (int), `netGrams` (numeric, the filament weight when new, such as 1000), `remainingGrams` (numeric, starts equal to `netGrams`), `status`: `sealed | open | empty`, `notes` (nullable), `lastDriedOn` (nullable date, the Japan date of the last drying cycle the printer listener saw end with the spool in the AMS; see [Drying and the last-dried date](data-model-phase-2.md#drying-and-the-last-dried-date)). Nothing but the listener writes it.
- File: `GET /api/spools/export` returns every spool as CSV (UTF-8 with a byte order mark, one row per spool: `id`, `filamentKey`, `filamentName`, `shop`, `purchasedOn`, `priceYen`, `netGrams`, `remainingGrams`, `status`, `notes`; a cell that starts with `=`, `+`, `-` or `@` gets a leading `'`, which import removes). `POST /api/spools/import/preview` reads the text of a file, with the comma, semicolon or tab between fields detected, and writes nothing. It lists each row as `ready`, `skipped` or `error` with the reason, and the columns it ignores. `POST /api/spools/import` plans the file again and adds the ready rows, minus the lines the owner chose to skip, in one transaction. Import only adds: a row with the id of a spool that exists is skipped and changes nothing, even when its grams differ, and import never deletes a spool or creates a filament. A row without an id is a new purchase, sealed and full. A row with an unknown id keeps its id, status and remaining grams, so an export loads into an empty shelf unchanged. A row without an id that repeats the filament, shop, date and price of an existing spool is flagged as a possible duplicate and stays ready. A file has at most 500 rows.
- `remainingGrams` is the sum of the spool's rows in `spool_change`, and the repository sets it to that sum in the same transaction that adds a row. No code writes the column any other way.
- `remainingGrams` never goes below 0. Deducting more than is left sets it to 0 and the use case still succeeds, because the real spool was evidently heavier than recorded.
- `PATCH /api/spools/:id/purchase` corrects `shop`, `purchasedOn`, `priceYen` and `netGrams`. The body carries `replaces`, the four purchase facts as the caller read them. A spool whose facts differ now answers 409 `SpoolPurchaseChanged` with the current facts, unless they already equal the requested ones. A change of `netGrams` to below `remainingGrams` answers 422 `NetGramsBelowRemaining`. A correction that leaves `netGrams` alone is never checked against the grams, because a weighed spool can read above its net grams. The tool `CorrectSpoolPurchase` saves the same correction for an assistant and is kept in the agent-write log. A correction that changes nothing writes nothing. `remainingGrams`, `status` and `notes` are never touched.
- `POST /api/spools/:id/purchase-effect` and the tool `PreviewSpoolPurchase` take the same body and write nothing, so an assistant can tell the owner what a correction would move before it saves one. Both return the effect: `printCount` (recorded prints with filament from the spool), `costChangeYen` (the sum over those prints of the new filament cost minus the old, each print rounded to whole yen as shown), `cashOutChangeYen`, and `years`, one entry per year report whose spool purchases change, with `closed` true for a year before the current Japan year. The preview and the saved correction compute the effect the same way.
- No cost is stored on a print.

### spool_change
One change to a spool's grams. A spool's rows add up to its `remainingGrams`.

- `id`, `spoolId` (FK spool), `kind`: `opening | bought | imported | printed | printCorrected | weighed | adjusted`, `grams` (numeric, signed: what the spool gained or lost), `leftGrams` (numeric, at least 0, the grams after the change), `at` (when the change happened: the purchase, the end of the print, the weighing), `actor` (the name of `CurrentActor` when the row was written), `reason` (nullable), `printJobId` (nullable FK print_job, set null when the print is deleted).
- A purchase writes `bought` and an import writes `imported`, each with the grams the spool starts with. A recorded print writes `printed` per spool, and a correction of its grams writes `printCorrected` with the difference. `PATCH /api/spools/:id` with `remainingGrams` writes `weighed` when `weighed` is true and `adjusted` otherwise, with the optional `reason`. A weighing that matches the stored grams still writes a row of 0 g, because the weighing happened. A write without grams, such as notes, a status or a purchase correction, writes no row.
- A row holds what the spool really moved. A print that takes more than is left writes the grams that were left, so the spool stops at 0.
- The migration gave every spool that existed one `opening` row of its grams at that moment, by `spooled`.
- `GET /api/spools/:id/changes` and the tool `ListSpoolChanges` return the rows newest first. Every cost reads the spool's price when it is read, so a correction reaches every print, product, design and report at once, and nothing remembers the old price.

### print_job (task 2)
One run of the printer.

- `id`, `startedAt`, `finishedAt` (nullable), `minutes` (int, nullable), `plate` (nullable text, the plate name from the design's `plates.toml`), `designId` (nullable FK design), `outcome`: `success | failed | cancelled`, `purpose`: `stock | personal | test | gift` (meanings in part H of `data-model-phase-2.md`), `failureReason` (nullable text; for a print the printer reported, filled once as the job is stored: the printer's sentence and code of each fault listed during the run, newest first, "Cancelled by the owner" for a cancel, and empty for a failure with no fault; the owner's edit replaces it and nothing the printer reports later does), `notes` (nullable), `source`: `manual | printer`, `printerJobId` (nullable, unique, the printer's own job id, so a job reported twice is stored once).
- `gramsEstimate` (nullable): `plate | progress | layers | layer-count`. A value marks the grams of the job as an estimate that the printer listener made. `plate` grams come from the recorded plate, because the sliced file was not read. `progress` grams are the sliced file's grams scaled to the progress of a stopped print. `layers` grams are the sliced file's feed up to the layer a stopped print reached. `layer-count` grams are the plate's grams times the share of layers printed, because the file's own layers could not be used. Null is a job with no such mark, including every job recorded by hand. `ListPrintJobs`, `GetPrintJob` and the REST API return the field.

### print_job_filament (task 2)
Grams one job used from one spool.

- `printJobId` (FK print_job, cascade delete), `spoolId` (FK spool), `grams` (numeric). Primary key `(printJobId, spoolId)`.

### print_job_output (task 2)
Finished items one successful job produced.

- `printJobId` (FK print_job, cascade delete), `productId` (FK product), `quantity` (int > 0). Primary key `(printJobId, productId)`.

## Derived values (task 2)

- Price per gram of a spool: `priceYen / netGrams`.
- Filament cost of a job: sum over its `print_job_filament` rows of `grams × price per gram of that spool`, rounded to whole yen at the end, not per row.
- Recording a job deducts each usage's grams from its spool and sets the spool `open` if it was `sealed`, all in one transaction with the job insert.
