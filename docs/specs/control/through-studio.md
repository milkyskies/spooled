# Commands through Bambu Studio

The X2D obeys only commands that Bambu's own software signs. Without Developer Mode, spooled cannot pause a print itself, and Developer Mode needs LAN Only Mode, which cuts off Bambu Handy and the cloud. Bambu Studio already sends those commands, signed, from its Device tab.

A small click service, the Studio driver, runs beside a signed-in Bambu Studio and presses the Device tab's buttons when spooled asks. The printer's own status reports, which spooled already reads over the local connection, decide what the screen shows. A click never counts as proof.

An example from the shop. The owner sees on the phone that a hook has lifted at layer 40 and taps Pause on the printer card. The button turns to "Pausing…" at once. The driver presses Pause in Studio. Four seconds later the printer reports itself paused, and the card says Paused with a Resume button. Had no report shown the pause within 20 seconds, the card would say "Studio didn't get the command through" with a Retry button.

**Status.** built in spooled (as built below); the Studio driver is its own work under the same issue · **Owns.** how spooled sends pause, resume and stop through the Studio driver, and how a command is judged · **Needs.** the printer connection, the Studio driver on the owner's Mac · **Size.** medium

## Decision

The owner decided to send commands through Bambu Studio instead of Developer Mode. On 2026-12-04 the owner made it the only route: Developer Mode is off and stays off, and every printer control goes through this driver. [Sending commands to the printer](printer-commands.md) owns the rules every command shares.

A command is judged only by the printer's next status report. The driver's answer can fail a command, because a button it could not press was never pressed. The driver's "sent" proves only that the click went through.

One command waits at a time. A second command while one is pending is refused, from the card and from the assistants alike.

The assistants Moss and Muse may pause, resume and stop through their tools. This replaces the earlier proposal that only the owner's web key sends commands.

## Behaviour

1. **Not set up.** Without the driver's address and token in the server's settings, every control is greyed and the card says "Printer control is not set up".
2. **Which buttons.** While a print runs, the card shows Pause and Stop. While it is paused, Resume and Stop.
3. **Pending.** A tapped button shows "Pausing…", "Resuming…", or "Stopping…", and every control is disabled until the command settles.
4. **Confirmed.** The command ends when a printer report shows the effect: a paused print for Pause, a running print for Resume, and a finished, failed or idle printer for Stop.
5. **Timed out.** No such report within 20 seconds ends the command with "Studio didn't get the command through" and a Retry button.
6. **Stop asks first.** Stop names the plate and progress and says it cannot be undone. Keep printing sits first. Only "Stop and cancel this print" sends it.
7. **Assistants.** The same three commands are tools, and each returns the same command record: pending, confirmed, or failed with a reason. A tool reads the latest command to learn how it ended.

## Starting a print

A start uses the same driver with three more commands, settled on 2026-12-03 beside the ones in issue 132. [Starting a print](start-print.md) owns how spooled uses them.

- `POST /commands` with `{ kind: "print-prepare", fileUrl, plate }`. The driver downloads the sliced file from `fileUrl` with no key, opens it in Studio, opens the Send print job dialog for that plate on printer talos, and stops there. `GET /commands/:id` for a finished print-prepare answers `sent` with `prepareId` and `mapping: [{ filament, colourHex, slot }]`, read from the dialog, with `slot` as the dialog writes it, such as "A2" or "Ext".
- `POST /commands` with `{ kind: "print-send", prepareId }` presses Send in that open dialog.
- `POST /commands` with `{ kind: "print-cancel", prepareId }` closes the dialog and sends nothing.
- A print-send or print-cancel with an unknown or stale `prepareId`, or with the dialog no longer open, answers `failed` with a reason.
- `GET /health` adds `controls.print: "found" | "missing"`.

## Edge cases

| Situation | What happens |
|---|---|
| The printer reports the effect with no command pending, such as a pause from the printer's screen | Nothing changes in the command record. The card follows the report |
| The driver says the command failed | The command fails at once with the driver's reason, and Retry is offered |
| The driver says sent, but no report shows the effect | The command fails after 20 seconds with "Studio didn't get the command through" |
| The driver cannot be asked how a command went | spooled asks again every second. The report still decides |
| A report shows the effect after the driver said failed | Too late: the command already failed. The card follows the report |
| Pause is asked while nothing prints | Refused with "The printer is not printing". Nothing reaches the driver |
| The server restarts while a command is pending | The pending command is forgotten. The card follows the printer's next report |
| A failed command whose button the printer no longer offers, such as a failed pause after the print ended | The failure is no longer shown |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The driver is busy with another command | The driver's reason, or "Studio is busy with another command" | The failed command, with Retry |
| Bambu Studio is not running, or its Device tab cannot be opened | The driver's reason, or "Bambu Studio is not running" | The failed command, with Retry |
| The driver's machine (the Mac or ceres) is down or unreachable | "The Studio driver is not reachable" | The failed command, with Retry |
| The driver refuses spooled's token | "The Studio driver refused spooled's token" | The failed command |
| Another command is pending in spooled | "Another command is still waiting for the printer" | Nothing new |

## Alternatives

- **Developer Mode.** Signs nothing and needs LAN Only Mode, which cuts off Bambu Handy and the cloud.
- **Trust the driver's "sent".** A click Studio swallowed would show as done. Bambuddy's changelog has a printer that ignored commands for a day while every one reported success.
- **Keep commands in the database.** A pending command lasts 20 seconds, and the printer's report after a restart says what happened, so memory is enough.

## Consequences

- The owner can pause, resume and stop from the phone, with Bambu Handy and the cloud still working.
- Commands stop while the Mac sleeps. The card says so.
- A Studio update can rename a button. The driver's self-check catches it, and the card shows the driver's reason meanwhile.
- The assistants can stop a print. Their tool descriptions say to stop only when the owner asked.

## Not in this feature

- The Studio driver itself: finding the buttons, answering Studio's dialogs and the self-check.
- Temperatures and speed, which use the same driver: [speed and temperatures](speed-and-temperatures.md). spooled has no chamber light command and no fan command, by the owner's choice.
- Drying, which comes later through the same driver.
- Loading and unloading a slot, which uses the same driver and the same one-command limit: [load and unload](../spools/load-unload.md).
- Starting a print, which uses the same driver: [starting a print](start-print.md).
- The Linux driver on the home server.

## How we know it works

- Tests with a fake driver: a pending pause confirmed by a paused report, the 20-second timeout, the driver's failure, a busy driver, a missing Studio, an unreachable driver, a missing setup, a second command refused while one waits, and a report that confirms with no command.
- Tests of the driver connection against canned answers: the token on every request, the driver's reasons on 409 and 503, a wrong token, and no answer.
- On the real X2D with the owner watching: pause and resume a small test print from the phone. None of this has been tried.

## Open

- Whether 20 seconds is long enough for a pause, which waits for the current move. The first real timings decide.

## Sources

- GitHub issue 132, the contract between spooled and the driver
- spooled: apps/api/src/application/use-case/send-printer-command.ts, apps/api/src/application/use-case/confirm-printer-command.ts, apps/api/src/infrastructure/printer/studio-driver.ts, apps/web/src/features/now/components/printer-controls.tsx
