# Starting a print from the app

Today the owner starts every print on a computer: slice in Bambu Studio, send to the printer, tap Print. spooled follows the print once it runs. A start from the app covers the step in between: the owner sees the next run in the queue, checks the plate, and starts it from the phone.

An example from the shop. The queue's first run is the hook coupon plate. The owner took the last print's parts off and tapped Plate cleared on the printer card. The owner taps Start on the run's queue card. A sheet names the plate, shows "Plate cleared" and asks "The printer will heat and move. Is the plate empty and clean?" The owner taps Start. The Studio driver opens the file in Bambu Studio and its Send print job dialog. spooled checks the dialog's slots against its own, the driver presses Send, and the card says "Starting" until the printer reports the hook coupon plate running.

**Status.** built in spooled (as built below); the driver's side is its own work under issue 132 · **Owns.** the checks before a start, the link to the file, the slot comparison, the wait for the printer, and who may start · **Needs.** the printer connection, the Studio driver on the owner's Mac ([commands through Bambu Studio](through-studio.md)), `SPOOLED_URL`, and the sliced file in spooled ([stored sliced file](../records/stored-sliced-file.md)) · **Size.** large

## Decision

The owner decided on 2026-12-03 that a start goes through Bambu Studio by the Studio driver. No USB stick and no Developer Mode. Studio sends the file to the printer the way it does when the owner presses Send at the computer.

A print starts only while the plate is cleared ([plate clear](plate-clear.md)). The check is the same for every start from spooled.

The owner and the assistants may both start a print. The owner taps Start on a queued run. Moss and Muse call the StartPrint tool, and other clients `POST /api/printer/start`. All three go through one use case with the same checks. An assistant's start while the plate is not cleared is refused with "The plate is not cleared". Only the owner can clear the plate, so the tool's description tells the assistant to ask the owner.

A start is judged by the printer's report alone. The driver pressing Send proves only that Studio got the click.

## Behaviour

1. **Choose the run.** Start shows on each queued run that has a plate. A run without a plate has no file.
2. **Checks.** spooled refuses the start, and nothing reaches the driver, unless all of these pass:
    - the plate is cleared;
    - the printer reports idle, finished or failed, since a printer rests in finished or failed until its next print;
    - the run is queued;
    - spooled keeps a sliced file for the run's plate;
    - every slot line of the run passes: each filament comes from a slot whose spool spooled knows and holds enough, or holds less while the run is marked print anyway;
    - no other start is in progress;
    - printer control and `SPOOLED_URL` are set.
3. **The sheet.** The sheet names the plate and the plate's state. A plate not cleared shows "Plate not cleared" with a Plate cleared button the owner taps after looking, which sets the same state as the tap on the printer card. The last line reads "The printer will heat and move. Is the plate empty and clean?" with Start, which stays grey until the plate is cleared.
4. **Prepare.** spooled signs a link to the plate's latest kept file that works for 10 minutes and asks the driver for `print-prepare` with that link and the plate number inside the file. The driver downloads the file, opens it in Studio, opens the Send print job dialog for printer talos and stops there. The card says "Opening the print in Studio…".
5. **Compare the slots.** The driver reads the dialog's mapping: each filament, its colour and the slot Studio chose, such as "A2", "Ext", or "-" for a filament Studio could not map. spooled compares the mapping with the slots its own slot lines expect, by material and colour. Any difference makes the driver close the dialog with `print-cancel`, and the start fails with "Studio's slots differ from spooled's" and each mismatch, such as "White PETG comes from A3 in Studio, but spooled expects A2".
6. **Send.** When the slots agree, the driver presses Send with `print-send`. The card says "Starting".
7. **Confirm.** The start ends when a printer report shows the run's plate running. The listener already ties a running plate to its queued run and moves the run to printing.
8. **Timed out.** No such report within 60 seconds of Send fails the start with "The printer did not start", and the card offers Retry, which opens the sheet again.
9. **The plate.** A print that starts, from spooled or from anywhere else, sets the plate to in use ([plate clear](plate-clear.md)).

## Edge cases

| Situation | What happens |
|---|---|
| Two phones tap Start together | The first starts. The second reads "A start is already in progress" |
| The plate is not cleared | "The plate is not cleared". Nothing reaches the driver |
| A print ran while spooled was away, after the last tap | The printer's start time of its last print is later than the tap, so the start is refused with "The plate is not cleared". A printer that reports no start time cannot give this away |
| The printer is printing or paused | "The printer is busy with another print". Nothing reaches the driver |
| The printer is offline | "The printer is not reporting" |
| spooled keeps no file for the plate | "spooled has no file for this plate" |
| A slot cannot feed the plate | "The slots are not ready:" and each slot line's sentence |
| A slot's spool is short and the run is marked print anyway | The start goes ahead |
| spooled knows none of the plate's filaments | "spooled does not know the plate's filaments", since the slots cannot be compared |
| Studio cannot open the file or the dialog | The start fails with the driver's reason |
| Studio takes longer than 3 minutes to open the print | "Studio did not open the print in time" |
| The driver cannot close the dialog after a mismatch | The start fails with the mismatches anyway. The dialog stays open with nothing sent, and the owner closes it in Studio. The log keeps the warning |
| Send goes through but no report shows the plate | "The printer did not start" after 60 seconds, with Retry |
| A report shows another plate running | The start keeps waiting and then fails |
| spooled restarts during a start | The start is settled as failed with kind ServerRestarted and retry never. The printer's next report shows whether the print runs, and the tracker follows it |
| A file holds several plates | The first plate with G-code inside starts |
| The owner starts a print in Studio instead | Works as today. spooled records it and sets the plate in use |
| An assistant starts while the plate is not cleared | Refused with "The plate is not cleared" |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| A check fails | The check's sentence, from the list above | Nothing |
| Printer control is not set up | "Printer control is not set up" | Nothing |
| `SPOOLED_URL` is not set | "spooled does not know its own address, so Studio cannot fetch the file" | Nothing |
| The driver's machine (the Mac or ceres) is down or unreachable | "The Studio driver is not reachable" | The failed start, with Retry |
| The driver refuses spooled's token | "The Studio driver refused spooled's token" | The failed start |
| The slots differ | "Studio's slots differ from spooled's" and each mismatch | The failed start, with Retry |
| No report shows the print | "The printer did not start" | The failed start, with Retry |

## The link to the file

The driver fetches the file from `GET /api/print-files/:id?expires=…&signature=…` with no API key. The signature is an HMAC of the file's id and the expiry time under a key the server makes at start and never stores. A link stops working 10 minutes after it was made, and a restart ends every link given out. A wrong or old link answers 404, as a missing file would. `SPOOLED_URL` is the address the Mac reaches spooled at, such as `http://ceres:3000`.

## Alternatives

- **A USB stick and an unsigned start.** The earlier proposal. It needed Developer Mode, which the owner keeps off. Developer Mode needs LAN Only Mode, which cuts off Bambu Handy and the cloud, and our X2D reported no external storage on 2026-12-01.
- **Trust Studio's slot choice.** Studio maps by its own rules, and a wrong slot prints with the wrong spool. The comparison costs one look at the dialog.
- **Press Send at once and compare afterwards.** A wrong mapping would already be printing.
- **Start on a timer without a tap.** Moved to [queue times](queue-times.md) with its own switch.

## Consequences

- The owner and the assistants can start a queued run from anywhere, with Bambu Handy and the cloud still working.
- Starting stops while the Mac sleeps. The card says so.
- The plate's state becomes the gate for every start from spooled.
- spooled serves its kept files to anyone with a fresh signed link.

## Not in this feature

- Choosing what to print and when: the queue ([queue times](queue-times.md)).
- The cleared state of the plate: [plate clear](plate-clear.md).
- Finding the dialog, reading its mapping and pressing its buttons: the Studio driver, issue 132.
- The build plate type, the print options, preheat and "Start next" on the printer card. They wait for a later version.
- Drying filament before a print: [humidity and drying](../spools/humidity-and-drying.md).

## How we know it works

- Tests with a fake driver: a start refused for each check (plate not cleared, printer busy, no file, a slot that cannot feed the plate), a second start refused while one is in progress, a mapping mismatch that cancels the dialog, a start confirmed by the plate's report, the 60-second timeout, and Studio failing to open the print.
- Tests of the comparison: Studio's slot names, a filament from the wrong slot, an unknown filament, a missing one and two colours of one material.
- Tests of the signed link: it works for 10 minutes, and another file, a changed time or another key fails.
- On the real X2D with the owner watching: a small test print started from the phone. None of this has been tried.

## Open

- How Studio's dialog writes a filament and its colour on our X2D. spooled looks for the material in the filament's text, allows a colour difference of 15 (CIE76) because the driver reads the colour from the screen, and takes "Ext" for either external holder. The first real dialog decides.
- Whether 60 seconds is long enough for the X2D to report a print Studio sent. Bambuddy's changelog has slow printers that took over two minutes to read a new file.
- How the file's name stays unique across designs while the tracker still matches the plate.

## Sources

- GitHub issues 41 and 132, the contract between spooled and the driver
- spooled: apps/api/src/application/use-case/start-print.ts, apps/api/src/domain/services/print-start-checks.ts, apps/api/src/infrastructure/files/signed-file-links.ts, apps/web/src/features/queue/components/run-start.tsx
- Bambuddy: backend/app/services/bambu_mqtt.py (the busy guard), CHANGELOG.md (issues 1150, 2598, 2589, 3538, 3454, 2762 and 3555)
