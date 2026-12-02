# Spools in and out as a spreadsheet file

Bambuddy moves its spool inventory in and out as a CSV file. The export holds one row per spool. The import shows a preview of each row as valid, an error or skipped before anything is written. Its changelog records the lessons: Excel in some countries saves CSV with semicolons between fields, a cell starting with an equals sign runs as a formula when opened, and an export without spool numbers broke every printed label when the file was imported elsewhere.

With this feature, spooled gives the owner a file of all spools, and a way to add many spools from a file with a preview. Example: the owner exports the shelf, opens it in a spreadsheet to total the purchases of a month, or pastes in ten spools bought in one order and imports them.

spooled today records a spool one purchase at a time, on the phone or through an assistant. The year report can be downloaded as CSV and holds spool purchases as yearly totals. No spool list can be downloaded, and no file can be loaded.

For this owner, the value is uneven. Export is useful for the books, for a spreadsheet, and as a plain copy of what the shelf holds. Import saves work only when many spools arrive at once, which an assistant can already do by recording each purchase. Import is the weaker half, and the proposal below builds it second.

**Status.** built · **Owns.** the spool file format, the import preview and what import may change · **Needs.** nothing · **Size.** medium

## Decision

Proposal: build export first. Build import only if the owner has a batch to bring in.

**Export.** One row per spool: its identifier, filament key, filament name, shop, purchase date, price in yen, net grams, remaining grams, status and notes. The file is UTF-8 with a byte order mark, so Japanese Excel reads the names. Cells that begin with an equals sign, plus, minus or at sign are marked as text, so a note cannot run as a formula. Bambuddy does the same.

**Import.** Each row needs a filament key that already exists. Import never creates a filament. A row with a known identifier is skipped, so a second import of the same file changes nothing, and no import edits an existing spool. A row without an identifier is a new purchase. The preview lists each row as ready, skipped with the reason, or in error with the reason. Pressing Import adds only ready rows, all in one step.

## Behaviour

1. The owner taps Export spools on the shelf page. The phone saves a file.
2. To import, the owner taps Import spools and chooses a file.
3. The preview shows counts of ready, skipped and error rows, and each row's line.
4. The owner confirms. The spools are added, and the shelf shows them.
5. A new spool counts toward the cash total and the year report on its purchase date, like any recorded purchase. The confirmation says so.

## Edge cases

| Situation | What happens |
|---|---|
| The file is saved by Japanese Excel as plain CSV | That format is Shift-JIS, not UTF-8. Import reads UTF-8 and tries Shift-JIS when UTF-8 fails. Not checked on the owner's Excel |
| The file separates fields with semicolons | Detected from the first line, as Bambuddy does |
| The file has a column import does not know | Ignored, with a warning in the preview |
| The filament key does not exist | The row is an error that names the key. Nothing is created |
| The price is negative, or text | Error for that row, others unaffected |
| Net grams are zero | Error |
| Remaining grams exceed net grams | Error |
| The purchase date is unreadable | Error, with the formats that work |
| An identifier already exists | Skipped as already recorded |
| The same identifier appears twice in the file | The first is ready and the second is skipped |
| The same purchase appears with no identifier | Looks like a duplicate: same filament, shop, date and price. Warned in the preview, and the owner chooses to skip |
| The file is very large | Refused above a limit, with the limit named. The limit is proposed at five hundred rows |
| Import is tapped twice | The second press finds every identifier known or no preview to confirm, and adds nothing |
| Two phones import together | Rows with identifiers are skipped by the second. Rows without could be added twice, and the duplicate warning shows at the next preview |
| An assistant records a spool while the preview is open | The confirmation re-checks and skips rows that now exist |
| The connection drops while confirming | Nothing is added, since the step is one write. The owner presses again |
| spooled restarts while confirming | Same |
| Names contain commas or line breaks | Quoted correctly in both directions |
| The export is opened and saved by Excel, then imported | Works if the saved file is UTF-8 or Shift-JIS and keeps the columns |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The file cannot be read as text | It is not readable text, with a hint about saving as CSV UTF-8 | Nothing |
| The header lacks required columns | Which columns are missing | Nothing |
| The write fails at confirm | Nothing was added | Nothing |

## Alternatives

- **Skip import. Assistants record each purchase.** Honest for this owner, and the likely right call until a batch exists.
- **Import that updates existing spools.** More power, and a wrong file could rewrite the books. Bambuddy updates nothing on import either.
- **A spreadsheet document instead of CSV.** Heavier, and the year report already uses CSV.
- **Keep Bambuddy's rule that identifiers survive.** Kept, because without it printed labels break. See [spool labels](spool-labels.md).

## Consequences

- The owner can total spool purchases outside spooled.
- An imported spool changes the cash total and the year report, so a wrong file makes wrong books. The preview and the one-step write limit the risk.
- The file format must be kept stable once someone depends on it.

## As built

- Export and import are both built, on the shelf page under Spool file. The format is in `docs/data-model.md`, spool.
- The preview and the confirmation are two calls. Confirming reads the file again, so a spool recorded after the preview is skipped.
- Import only adds. A row with the id of a spool that exists is skipped, and the preview says when the grams in the file differ from the spool. That settles "import never changes grams silently" by changing nothing.
- A row without an id that repeats an existing purchase is warned and stays ready. The owner ticks it to skip. Two identical rows in one file are not flagged, because two rolls of one order look the same.
- A file of semicolons or tabs is read. The browser decodes UTF-8 and falls back to Shift-JIS.
- Not checked on the owner's spreadsheet: which encoding it saves.

## Not in this feature

- Importing filaments, prints or orders.
- Exporting from Bambuddy or Spoolman. Spooled is the only record.
- Excel files other than CSV.
- Editing spools by import.

## How we know it works

- Export, then import into an empty copy, gives identical spools, with the same identifiers.
- A second import adds nothing.
- A file with one bad row imports the others only after confirming, and names the bad row.
- A Japanese filament name survives export, spreadsheet and import.
- A note beginning with an equals sign is text in the spreadsheet.

## Open

- Does the owner need import at all? The owner decides.
- Which encoding does the owner's spreadsheet app save? Not checked.
- Is five hundred rows a good limit? Nobody has measured a need.

## Sources

- Bambuddy: backend/app/services/spool_csv.py, CHANGELOG.md (CSV import and export, issues 1576, 3520, 3523)
- spooled: apps/api/src/application/use-case/record-spool-purchase.ts, apps/api/src/presentation/http/year-report-csv.ts, apps/api/src/domain/models/spool.ts
