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
- The next step of a design is its first open task (part K of `data-model-phase-2.md`). A design read back carries `openTaskCount` and `firstOpenTask` (`id`, `text` and `who`, or null).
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

### filament
A kind of filament, not a physical roll. Spooled owns every fact about a filament, and other tools read the facts from `GET /api/filaments`. `key` is the filament's lasting short name, lowercase with hyphens, such as `elegoo-rapid-petg-white`. Designs use the key to name a filament.

- `id`, `key` (unique), `name`, `brand`, `material`, `colourHex` (nullable, `#rrggbb`), `diameterMm` (numeric, default 1.75), `speckleColourHex` (nullable, `#rrggbb`), `notes` (nullable), `nozzleSettings`, `bedSettings`.
- `material` is any plastic, written in capitals and matching `^[A-Z][A-Z0-9+-]*(_SUPPORT)?$`, such as `PETG`, `ASA`, `PA-CF` or `PLA_SUPPORT`. `OTHER` stands for a plastic with no name of its own. Create and update trim and capitalise what they receive.
- `nozzleSettings` is a list of `{ diameterMm, slicerPreset, nozzleTemperatureC | null }`, at most one per nozzle diameter (0.2, 0.4, 0.6, 0.8), stored in `filament_nozzle_setting`. `slicerPreset` is the Bambu Studio filament preset name, including the nozzle, such as `Generic PETG @BBL X2D 0.4 nozzle`. `nozzleTemperatureC` is 150 to 350.
- `bedSettings` is a list of `{ bedType, usable, bedTemperatureC | null }`, at most one per build plate type, stored in `filament_bed_setting`. `usable: false` means the filament must not print on that build plate type. `bedTemperatureC` is 20 to 120. The build plate types are in part L of `data-model-phase-2.md`.
- On update, a list that is passed replaces the stored list, and an omitted list keeps it.
- `speckleColourHex` is the fleck colour of a flecked filament such as marble.
- Both temperatures are whole °C that replace the slicer preset's temperatures on every layer, the first included. A preset's temperature can fall outside the filament maker's range. `null` means the preset's own temperature is used.
- `slicerPreset` and `notes` are free text and never blank. On update, an omitted optional field keeps its value and `null` clears it.
- The migration turned each stored preset into the 0.4 entry with its nozzle temperature, and each bed temperature into a usable `Textured PEI Plate` entry. A nozzle temperature without a preset became a sentence at the end of `notes`, because an entry needs a preset.

### spool
One physical roll bought from a shop.

- `id`, `filamentId` (FK filament), `shop` (such as "Amazon"), `purchasedOn` (date), `priceYen` (int), `netGrams` (numeric, the filament weight when new, such as 1000), `remainingGrams` (numeric, starts equal to `netGrams`), `status`: `sealed | open | empty`, `notes` (nullable).
- `remainingGrams` never goes below 0. Deducting more than is left sets it to 0 and the use case still succeeds, because the real spool was evidently heavier than recorded.

### print_job (task 2)
One run of the printer.

- `id`, `startedAt`, `finishedAt` (nullable), `minutes` (int, nullable), `plate` (nullable text, the plate name from the design's `plates.toml`), `designId` (nullable FK design), `outcome`: `success | failed | cancelled`, `purpose`: `stock | personal | test | gift` (meanings in part H of `data-model-phase-2.md`), `failureReason` (nullable text), `notes` (nullable), `source`: `manual | printer`, `printerJobId` (nullable, unique, the printer's own job id, so a job reported twice is stored once).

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
