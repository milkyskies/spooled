# Starting a print from the app

Today the owner starts every print on a computer: slice in Bambu Studio, send to the printer, tap Print. spooled follows the print once it runs. A start from the app would cover the step in between: the owner sees the next run in the queue, checks what is in the slots, and starts it from the phone.

An example from the shop. The queue's first run is the hook coupon plate. The owner opens it on the Now screen and sees "Ready to start": the three ticks are done and every check passes. The owner taps Start. A sheet lists the plate, which spool goes to which nozzle, the build plate and the options. The owner confirms. spooled sends the file, tells the printer to print it, and the card moves to "Starting".

spooled cannot do any of this today. It has the readiness checks, the three ticks of each run, and the file's name and place for a print that is already running. It has never sent a file or a command. Every command here goes through [sending commands to the printer](printer-commands.md).

**Status.** proposed, not built · **Owns.** sending the file, where it is stored, the slot and nozzle mapping, the build plate type, the print options, the checks before a start, preheat and starting the next queued run · **Needs.** the printer connection, Developer Mode, external storage in the printer (a USB stick), and the sliced file in spooled · **Size.** large

## Decision

Proposal: a print starts only when the owner taps Start on the confirmation sheet. Nothing in spooled starts a print, heats the printer or sends a file by itself. The one exception is a run the owner scheduled for a set time, which belongs to [queue times](queue-times.md) and needs its own switch.

Proposal: build this last of the control features. It needs a USB stick, the stored file and the most unhappy paths.

Proposal: the printer gets a copy of the file on its external storage, and spooled keeps the master copy ([stored sliced file](../records/stored-sliced-file.md)). The printer's internal memory cannot be reached from outside. Bambuddy reaches only external storage over the file port, and two requests to send to internal memory are still open there. Our X2D reported no external storage on 2026-12-01, so a USB stick is a requirement. Whether a stick fits and works in our X2D is not checked.

Proposal: preheat is not in the first version. The printer heats itself at the start, and the owner prints PLA, PETG and TPU, which need no soak. It returns when the owner prints ABS, ASA, nylon or polycarbonate.

## Behaviour

1. **Choose the run.** The first queued run, or any run the owner opens. A run without a plate has no file and cannot be started from the app.
2. **Checks.** The sheet shows the readiness checks of [Ready to print](../../data-model-phase-2.md) that have not passed, plus the run's three ticks, each with its sentence. A run that is not ready can start only through the existing Print anyway tap, which names the checks.
3. **Slot and nozzle mapping.** For each filament of the plate, the sheet shows the chosen slot and the nozzle it prints from, for example "Filament 1, white PETG, slot 2 of the AMS, left nozzle". The slot holds the spool that spooled has recorded for it. A filament with no spool in any slot, a slot that spooled has not yet matched to a spool, or two plate filaments mapped to one slot blocks the start with the reason. The owner may change a slot on the sheet when another slot holds the same filament.
4. **Build plate.** The sheet shows the type the plate was sliced for and the type spooled believes is fitted. A mismatch blocks the start until the owner fixes the setup or confirms. The printer reports a plate code, such as P0101. Whether several build plates share one code is not known, so the sheet does not count on the printer to tell plates apart, and the owner's "Right plate on" tick is the guard.
5. **Options.** Calibrations are on "auto", as Bambu Studio sends them: bed levelling, flow calibration, vibration compensation and, for two nozzles, nozzle offset calibration. First-layer inspection is off. The timelapse switch is off and owned by [timelapse](../eyes/timelapse.md). The owner changes defaults once in settings and any option on the sheet. Whether "auto" on the X2D skips a calibration done recently is not checked on our X2D.
6. **Confirm.** The sheet's last line reads "The printer will heat and move. Is the plate empty and clean?" with Start as the button. The sheet shows the estimated time and finish.
7. **Send the file.** The card shows "Sending" with a progress bar. Bambuddy measured about 150 KB per second into a printer's storage, so a 40 MB file takes several minutes. During the send the connection may go quiet, and spooled does not treat that silence as a lost connection. Bambuddy hit this on an A1 and broke the print command by reconnecting just before it.
8. **Start command.** Sent only if the printer's state, read fresh, is idle, finished or failed, and no start is already in progress. The state must not be older than 15 seconds. This guard matters: Bambuddy found that a start sent to a busy A1 mini cancelled the print that was running.
9. **Wait and follow.** The card says "Starting" until the printer reports preparing or running with the plate's name. Bambuddy's wait is 90 seconds, but its own changelog shows slow printers took up to 135 and 210 seconds to read a new file. Proposal: wait four minutes, not measured on our X2D. During the wait spooled does not drop its connection, because Bambuddy's reconnect during a slow read made the printer fail with a file error. After the printer reports the run, the existing tracker moves the run's queue entry to printing as it does today ([save print at start](../records/save-print-at-start.md) adds what the start knows).

## Edge cases

| Situation | What happens |
|---|---|
| No external storage in the printer | The sheet says "The printer has no USB stick". Nothing is sent |
| The stick is full | The printer or the upload refuses. "The stick is full." Files spooled sent earlier can be deleted from the sheet after the owner confirms |
| Two phones tap Start together | The first starts. The second reads "A start is already in progress" |
| Studio or the printer's screen starts a print during the upload | The start command is not sent, because the state is no longer idle. The uploaded file stays on the stick |
| The connection drops during the upload | The upload stops, the partial file may stay on the stick, and the card says "Not started". Nothing is retried by itself |
| The connection drops after the start command | "Not known". After the reconnect the card follows what the printer reports. If it is printing the plate, the run is tracked as usual |
| spooled restarts during the upload | The upload is lost. The run stays queued. A partial file may remain on the stick |
| spooled restarts after the start command | The first report shows the print, and the tracker handles it. The send's log row reads "not known" |
| The printer takes the command and stays idle | "No effect seen" after the wait. The owner checks the printer. spooled sends nothing again |
| The printer shows an error right after the start | The error strip appears ([printer errors](printer-errors.md)) |
| The spool in a slot is not what spooled recorded | The check cannot know. [Wrong material warning](../spools/wrong-material-warning.md) compares the printer's report with the recorded spool. The sheet names a mismatch, and the owner fixes it or confirms it before the start |
| A slot's spool is short of filament for the plate | The filament check fails and the sheet says so. The owner may print anyway |
| A mapping that names no slot | Blocks. Bambuddy found that an unresolved mapping once sent a print against an empty feed |
| A plate prints only from an external holder | The mapping names the holder by side. The numbers inside a message differ between printers, so the builder tests both holders on the X2D |
| A run mixes a filament only the left nozzle may print (TPU from the external spool) with others | The mapping follows the file, and the sheet blocks any mapping that gives TPU to the right nozzle |
| The sliced file is for another nozzle size | The setup check fails and the sheet names the nozzle to change |
| The sliced file is no longer current | The slice check fails. The owner slices again on the computer |
| Two plates of different designs share a name | The file's name must carry something more than the name, or the tracker moves no entry. Open |
| The file has a planned pause | The sheet says "Pauses at layer 52" when the file shows one ([queue times](queue-times.md)) |
| The owner starts the print on Studio instead | Works as today. spooled records it. The ticks are not required |
| An assistant asks to start | Refused. Assistants read the state, and a start needs the owner's tap |
| The first report after a connection has not arrived | The Start button is hidden |
| Developer Mode off | "Developer Mode is off on the printer." Nothing is sent |

## Starting the next queued run

After a print ends and the owner has ticked the plate clear ([plate clear](plate-clear.md)), the card offers "Start next: hook coupon plate". It opens the same sheet. One tap starts nothing: the owner still confirms. A print that failed or was cancelled puts its run back in the queue unticked, so the next run is the repeat, and the sheet says "The last print failed. Is this the right run?" Bambuddy has an option that holds a run until the previous one succeeded. Here the failed state is simply shown on the sheet.

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The file is not in spooled | "spooled has no file for this plate" | Nothing |
| The upload fails | The printer's reason when there is one | A log row. The run stays queued |
| The printer refuses the start | The printer's reason, with the Developer Mode banner when that is the cause | A log row |
| The file is rejected as unreadable | "The printer could not read the file". Bambuddy saw this when a reconnect interrupted a slow read | A log row |
| No effect seen | "The printer has not started. Check the printer" | A log row |

## Alternatives

- **Start it from Bambu Studio and only follow in spooled.** What happens today, and the start has no readiness gate.
- **Send to internal memory.** Needs a tunnel on another port that is not implemented even in Bambuddy.
- **Start on a timer without a tap.** Moved to [queue times](queue-times.md) with its own switch.
- **Preheat first, by default.** Heats a printer nobody has confirmed is clear, and gives nothing for PLA.

## Consequences

- The start is the most dangerous command, since it heats and moves a printer that could be unattended. It has the longest sheet and no shortcuts.
- A USB stick sits in the printer, and its files must be cleaned up.
- Readiness checks stop being advice and become the gate for the start.
- spooled holds the sliced files, which can be large.

## Not in this feature

- Choosing what to print and when: the queue ([queue times](queue-times.md)).
- Confirming the plate is clean: [plate clear](plate-clear.md).
- Drying filament before a print: [humidity and drying](../spools/humidity-and-drying.md).
- Writing a spool's colour to a slot: [slot write-back](../spools/slot-write-back.md).

## How we know it works

- A ready run starts after one confirmation and ends up tracked on the card.
- A busy printer never receives a start command.
- A run with a missing spool, a wrong nozzle size or an unticked box does not start without the owner's Print anyway.
- Cutting the connection mid-upload leaves the run queued and sends no start.
- On the real X2D with Developer Mode on and a stick in it: that the printer accepts a file sent by spooled, how long it takes to read it, which numbers the mapping needs for the left and right nozzles and both holders, and what the plate type field does. None of this has been seen.

## Open

- Whether a USB stick goes into the printer. The owner decides.
- How the file's name stays unique across designs while the tracker still matches the plate.
- Whether the exported file runs on the printer without Studio sending it. Not checked on our X2D.
- Whether to delete files from the stick after each print. The owner decides.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (the start command, mapping, busy guard), backend/app/services/print_storage.py, backend/app/services/print_scheduler.py, backend/app/services/bambu_ftp.py, CHANGELOG.md (issues 1150, 2598, 2589, 3538, 3454, 2762 and 3555)
- spooled: docs/data-model-phase-2.md (Ready to print, queue, fitted setup), apps/api/src/application/use-case/follow-printer.ts, apps/api/src/infrastructure/printer/bambu-files.ts, apps/api/src/infrastructure/printer/print-file-paths.ts
- fab repository: tools/print/plate.py (the exported file), docs/making/research/2026-12-01-bambuddy.md
