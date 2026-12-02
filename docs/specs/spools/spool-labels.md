# Spool labels with a code to scan

A shelf of spools that look alike is hard to search. Bambuddy prints a label for each spool with a QR code, the spool's number, and its colour and material. Scanning the code opens the spool or puts it into a printer slot.

With this feature, spooled prints a label for a spool. A phone's camera app scans the code and opens that spool in spooled. Example: the owner picks up a grey PETG spool, scans its label, sees 640 grams left, and taps the slot it goes into.

spooled today has nothing like it. A spool has an identifier no person reads, and the owner finds a spool by scrolling a list grouped by material. Choosing which spool sits in a slot is a record in spooled and nothing more, since spooled sends no command to the printer for it.

**Status.** built, first step only · **Owns.** what a label shows, what its code holds, and what a scan does · **Needs.** nothing · **Size.** medium

## Decision

Proposal, in two steps.

First step: a label for one spool, or for all spools that have none, printed from the phone's browser. The code holds the address of the spool's page in the owner's spooled. It never holds the access key. The phone's camera app opens the address. A phone that has not entered its access key sees the key screen, as for any page.

The label shows the code, the filament's name, the material, a colour swatch and the shop with the purchase month. It never shows grams, since grams change.

Second step, only if the first is used: a Scan button inside spooled that reads the code and offers Put in slot. It needs the browser to allow the camera, which needs a secure address. spooled already answers over HTTPS, and whether the phone trusts the certificate is not checked.

Label size and the printer for labels are not chosen. Nothing is known about what label printer the owner has, if any. The label is drawn in the browser and printed through the phone's own print dialog, or saved as an image for a label printer's app.

## Behaviour

1. The owner opens a spool and taps Label. A preview shows the label.
2. The owner taps Print, or Save image.
3. The owner sticks the label on the spool's side.
4. Later, scanning the code opens the spool's page. It shows the filament, remaining grams, status, price and the slot it sits in. A slot button records which slot holds it.
5. A label can be printed again at any time. The code does not change.

## Edge cases

| Situation | What happens |
|---|---|
| The spool does not exist, such as after a database reset | The page says no such spool and offers the shelf |
| The spool is empty | The page opens and says empty. Putting it in a slot asks first |
| The filament was renamed after printing | The code still works. The printed name is out of date, and a new label is optional |
| The phone has no access key yet | The key screen appears, then the spool opens. Not checked whether the address survives that step |
| The spool is already in another slot | Putting it in this slot releases the other, as choosing a spool does today |
| The slot already holds another spool | Asks before replacing, as today |
| Two phones scan and assign at once | The last choice wins, and the first phone sees the change at its next refresh |
| An assistant assigns while the owner scans | Same as two phones |
| The name has Japanese characters | The label is drawn in the browser, so the phone's own fonts apply. Bambuddy's PDF labels showed empty boxes for characters outside the Latin set until it embedded fonts |
| A long name | It wraps onto more lines. If it still does not fit, it is cut, and the code remains whole |
| The code is printed too small to scan | Preview shows the printed size. Smaller than about fifteen millimetres is refused, a limit not tested on the owner's phone |
| A label is scanned while the printer is printing | Only a record changes. spooled sends the printer nothing |
| The printer reports a different material than the scanned spool | The slot assignment is saved. Warning about it is [wrong material warning](wrong-material-warning.md) |
| The same label is scanned twice | The second open changes nothing |
| spooled restarts | The code is an address with an identifier, so labels survive. The identifier must never be reused after a reset |
| The address of spooled changes | Old labels stop working. The page that prints labels says which address the codes hold |
| Bambu's own tagged spool | It needs no label. The tag reads on the printer |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The preview cannot draw | The label could not be made | Nothing |
| The scan opens a page that fails to load | The usual failed page | Nothing |
| The scan comes from a phone that cannot reach the server | The phone's own error. spooled hears nothing | Nothing |

## Alternatives

- **A short number on each spool, as Bambuddy does.** Easy to read aloud and type. It needs a new number on every spool and a rule that numbers never repeat. Open below.
- **Labels from the server as a PDF.** Needs fonts on the server for Japanese. Drawing in the browser avoids that.
- **Colour dots on the spool.** Cheaper, and no scan.
- **NFC tags.** Needs a reader and tags. Bambuddy has this on its own device. Not for this owner.

## Consequences

- A scan finds a spool in seconds.
- Printing a label for a purchase becomes a small chore. A batch for every spool without one removes it.
- Labels outlive renames and survive restarts, and break when the address changes.

## As built

- The first step is built. A spool's page is `/spools/<id>` and its label is `/spools/<id>/label`. `/spools/labels` holds the labels of every spool that is not empty.
- The label is 60 by 30 mm, with a 22 mm code, the filament name, the material, a colour swatch and the shop with the month. It never shows grams. The browser draws it and the phone's print dialog prints it.
- The code holds `<address of spooled>/spools/<id>`. The label page shows the address.
- The spool page has a button per slot. It asks first when the slot holds another spool or the spool is empty.
- Not built: Save image, the Scan button inside the app, a short number per spool, and a record of which spools already have a label.
- Not checked: a scan from a phone camera, and the printed size on the owner's label printer.

## Not in this feature

- Writing spool data to the printer: [slot write-back](slot-write-back.md).
- Reading Bambu's tags.
- Printing a label sheet for many spools at once with a fixed grid. The first step covers one spool and a simple batch.
- Importing spools: [spool import and export](spool-import-export.md).

## How we know it works

- A printed label's code, scanned with the phone's camera, opens the right spool.
- A label printed before a rename still opens the spool.
- A label of an unknown identifier shows the not-found page.
- A Japanese filament name prints legibly.

## Open

- What label printer or sticker size will the owner use? Not checked. The owner decides.
- Should each spool get a short number as well? The owner decides.
- Is the address of spooled served securely, so an in-app scanner can use the camera? Not checked.

## Sources

- Bambuddy: backend/app/services/label_renderer.py, frontend/src/components/QrSpoolScanner.tsx, frontend/src/utils/labelSheetLayout.ts, CHANGELOG.md (labels, QR scanner and its photo fallback, issues 1574, 3553, 3560, 3616)
- spooled: apps/api/src/domain/models/spool.ts, apps/api/src/application/use-case/load-spool.ts, apps/web/src/features/shelf
