# Name the spool on the printer and read it back

A slot on the printer's screen shows a material, a colour and a filament name. For a spool that is not Bambu's, nobody sets those on the printer unless the owner types them in. spooled today only listens: it reads what the printer says about a slot and keeps its own record of which spool sits there.

With this feature, spooled also tells the printer. The owner picks the black PETG for slot 2 on the phone, and spooled sends the printer the spool's material, colour and temperature range. Then it watches the printer's next reports to see whether slot 2 really took them, and says so. Bambuddy does this in two steps, a write and a read-back, because the printer often answers "success" and stores something else. Its issue 2582 was a spool that never showed up in Bambu Studio, and its issue 2987 was a colour with lowercase letters that a firmware stored as zeros while reporting success.

The write changes only what the slot displays and what the printer uses to pick settings. It moves nothing and heats nothing.

**Status.** proposed, not built · **Owns.** writing a spool's details to a slot, and confirming that the slot took them · **Needs.** the printer connection and Developer Mode (the printer takes no unsigned commands while it is off) · **Size.** medium

## Decision

Proposal: write to the slot when the owner picks a spool for it, wait up to thirty seconds for the printer's own reports to show the new values, and tell the owner one of three things: confirmed, not confirmed, or refused. Thirty seconds is Bambuddy's number and has not been tried on an X2D.

The write happens only on the owner's pick, or on a retry the owner asks for. A change in the printer's report never causes a write. That rule keeps spooled from fighting the printer's screen, which Bambuddy's issue 3434 shows is easy to do.

The temperature range comes from the filament's limits in spooled. A filament without limits cannot be written, and the app says "Set this filament's temperature limits first". Nobody has checked a range for such a filament, and the printer uses the range for its own decisions.

Nothing is sent until the owner has turned on "write to the printer" in settings, after Developer Mode has been tested once with a harmless slot.

## Behaviour

1. The owner picks a spool for slot 2 on the phone. Choosing it saves the spool as the slot's manual choice, as today.
2. If the switch is on and the printer is connected, the phone shows "Writing to slot 2".
3. spooled sends the material, colour, name and temperature range, and asks the printer for a fresh full report.
4. The slot's next report matches: the phone shows "Slot 2 now shows black PETG" and the slot is marked as written.
5. No matching report within thirty seconds: "Could not confirm. Check the slot on the printer." with a Retry button.
6. The printer answers with a refusal: the phone shows the printer's own reason and the slot is marked as not written.

Colours are sent in capital letters. A name with no maker is sent without a missing word. Both are fixes from Bambuddy's issue 2987.

## Edge cases

| Situation | What happens |
|---|---|
| The report that follows the write shows the new material | spooled sees values it wrote itself and keeps the owner's choice. It does not start the automatic match |
| The owner changes the slot on the printer's screen afterwards | The report changes, and the existing match runs as today. The slot is no longer marked as written |
| The slot is feeding the print that is running | The printer refuses a setting for that slot (Bambuddy issue 3434). spooled does not send. It keeps the choice, marks it "waiting", and sends once when the print ends |
| The server restarts while a write is waiting | The waiting mark is kept. After the restart, the write is sent when the printer is idle |
| The printer is offline | Nothing is sent. The choice is saved and marked waiting. The write is sent when the connection returns and the printer is idle |
| The connection drops after the write is sent | The result is "not known". spooled never calls it a failure. A later report that matches turns it to confirmed |
| Two phones pick different spools for one slot | The later pick wins. Only the newest write is read back, and an older one is dropped |
| An assistant picks the spool | It writes the same way. The result is returned to the assistant in words |
| The owner picks the same spool again | The write is sent again, and the read-back repeats |
| Another spool of the same material and colour is picked | The report would look the same before and after, so the read-back also checks that the printer answered |
| The first report after the write is partial | Only the fields it carries are compared. The slot stays "checking" until the rest arrives or thirty seconds pass |
| The slot is empty on the printer | spooled does not write. A slot with no spool in it has nothing to name |
| The slot is an external holder | The two holders are addressed differently from the AMS slots, and Bambuddy admits it never confirmed the left holder on a two-nozzle printer. Not seen on our X2D. Test the left holder on its own first |
| The spool is tagged with Bambu's own tag | The printer already names it. spooled does not overwrite it unless the owner confirms |
| The printer is running a print started from Studio | The slot that print uses is treated as above. Other slots can be written |
| The owner is changing a slot on the printer's screen at that moment | The later of the two reports wins. spooled does not retry by itself |

## Errors

| Failure | What the owner is told | What is kept | What is tried again |
|---|---|---|---|
| Developer Mode is off and the printer refuses | "The printer takes no commands. Turn on Developer Mode." | The choice | Nothing, until the owner retries |
| The printer refuses the values | The printer's own reason | The choice, marked not written | Nothing |
| No matching report in thirty seconds | "Could not confirm" | The choice, marked not confirmed | The owner taps Retry |
| The filament has no limits | "Set this filament's temperature limits first" | The choice | Nothing |

## Alternatives

- **Write on every change of the printer's report.** Bambuddy did this and the printer refused it each time during a print.
- **Skip the read-back.** Simple, but a refused or half-stored write would look like success.
- **Write by hand only, with a button.** Safer, but the owner would forget it and the printer's screen would stay wrong.

## Consequences

- The printer's screen and Bambu Studio show the spool the owner chose.
- spooled gets a second state per slot: written, waiting, or not confirmed.
- The write may reset the slot's pressure advance selection. Not checked. See [pressure advance](pressure-advance.md).

## Not in this feature

- Comparing material before the pick: [wrong material warning](wrong-material-warning.md).
- Loading or unloading the filament itself: [load and unload](load-unload.md).
- Re-reading a Bambu tag.

## How we know it works

- A write followed by a matching report shows confirmed.
- A report that matches what spooled wrote never replaces the owner's choice.
- A write during a print is held and then sent once.
- On the real X2D, with Developer Mode on: write slot 1, then write the left external holder, then change slot 1 on the screen.

## Open

- Does the X2D answer a write from spooled with a refusal, success or nothing? Not tested by anyone.
- Which filament identifier does the printer need for a spool that is not Bambu's? Bambuddy has a table of generic ones per material, and spooled's filament holds only a preset name. The owner decides whether to enter one per filament.
- Is thirty seconds right? The owner decides after the first test.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py, backend/app/services/slot_preset_writer.py, backend/app/utils/filament_id_tables.py, CHANGELOG entries for issues 2582, 2756, 2987, 3434 and 3513
- spooled: apps/api/src/application/use-case/load-spool.ts, apps/api/src/application/use-case/apply-tray-report.ts, apps/api/src/domain/services/compare-trays.ts, docs/data-model-phase-2.md part G
