# Load and unload filament from the app

Loading pulls filament from a spool through the AMS to the nozzle. Unloading pulls it back out. Both happen on the printer's own screen today, and both heat the nozzle. A slot holding a spool is not the same as a slot being loaded: only one slot feeds each nozzle at a time.

With this feature, the owner can load a slot or unload the loaded one from the phone. Example: the owner changes from white PETG in slot 1 to black PETG in slot 2, taps Unload on slot 1, waits for it, then taps Load on slot 2, and the phone shows "Loaded" when the printer says so. Bambuddy added the same two buttons after its issue 891, mostly for external spools on a printer with two nozzles.

Today spooled sends nothing to the printer except a request for a full report, and it does not know which slot is loaded.

**Status.** proposed, not built · **Owns.** load and unload from the app, and what is shown while they run · **Needs.** the printer connection and Developer Mode · **Size.** medium

## Decision

Proposal: add Load and Unload to each slot, behind a confirmation that names the slot, the nozzle temperature and the fact that the nozzle heats. Both are refused while a print is running or paused. The owner is told to stand at the printer.

The temperature never comes from a hidden default. Bambuddy sends 210 degrees when the nozzle is cold on unload and 215 degrees for the right nozzle on load, numbers it chose itself. spooled uses the temperature of the filament in the slot, for the diameter of the nozzle it feeds, or refuses and says "Set a nozzle temperature for this filament". A temperature outside the filament's limits is refused, as everywhere in spooled.

Whether the printer itself picks the temperature when told nothing is not known. Bambuddy sends "no value" for AMS slots and that came from a Bambu Studio capture on other models. Not tested on our X2D.

## Behaviour

1. The owner taps a slot, then Unload.
2. The phone asks: "Unload slot 1? The printer heats the nozzle to the filament's own temperature and pulls the white PETG back. Stay at the printer." Two buttons: Unload, Cancel.
3. spooled sends the command. The slot shows "Unloading", taken from the printer's reports.
4. When the report shows no slot loaded, the slot shows "Unloaded". The spool stays recorded in the slot, because it is still in the AMS.
5. Load works the same way for a slot that holds filament, and ends when the report shows that slot as the loaded one.
6. Neither button can be stopped from the app once sent. The phone says so in the question. The printer's screen stops it.

## Edge cases

| Situation | What happens |
|---|---|
| A print is running or paused | Both buttons are off, with the reason "A print is running". A runout pause is handled on the printer's screen. Not tested whether the printer would accept it |
| The slot reports empty | Load is refused: "Nothing is in this slot" |
| The slot holds a spool whose filament has no nozzle temperature | Refused with the instruction above |
| The spool is TPU and the slot feeds the right nozzle | Refused: TPU feeds only the left nozzle, from the external holder, as the printer notes say. Which holder feeds which nozzle comes from Bambuddy's source and is not seen on our X2D |
| The external holders | They are addressed differently from the AMS slots. Bambuddy's left holder form was captured on a single-nozzle printer and its right holder form on another two-nozzle printer. Not checked on our X2D, so test each holder alone |
| The AMS feeds both nozzles | Whether one AMS feeds both nozzles is not confirmed in the printer notes. spooled sends no nozzle choice and watches which nozzle the report names after the load |
| The owner taps twice, or two phones tap at once | One command per slot is in flight. A second tap shows the same "Loading" state and sends nothing |
| An assistant asks for a load | The tool refuses until the owner has confirmed this exact action in the conversation |
| The connection drops after the command | The state shows "Not known. Check the printer." spooled does not send again |
| spooled restarts during a load | Nothing is kept on the server about the action. After the restart, the slot shows what the printer reports |
| The owner starts a load on the printer's screen at the same time | The printer decides what it does. spooled shows the report and does not retry |
| The printer reports no change within five minutes | "Not confirmed. Check the printer." Five minutes is my guess, not a measurement. The printer's own load time is not recorded |
| Unload while the nozzle is already hot from something else | The current nozzle temperature is used |
| A print starts while a load is still running | The print start is the owner's act on the printer. spooled shows both and warns on the card |
| The unloaded slot's spool | It stays in the slot. Only [slot release wait](slot-release-wait.md) releases it, and only when the slot reports empty |
| The slot's name on the printer is wrong or missing | Load works regardless. Naming is [slot write-back](slot-write-back.md) |
| The load is for a spool of another material than the one the slot reports | The question names both, as in [wrong material warning](wrong-material-warning.md) |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Developer Mode off, or the printer refuses | The printer's reason, or "The printer takes no commands" | Nothing changes |
| The report never shows the change | "Not confirmed" | The slot's spool |
| The temperature is missing or outside limits | The instruction above | Nothing is sent |

Nothing is retried by itself. A repeated command would heat and move again.

## Alternatives

- **Do it only on the printer's screen.** Safe and already works, but the owner is at the printer for it anyway and gains little on a phone.
- **Send a default temperature like Bambuddy.** Not decided by the owner, and an unload of the wrong plastic at 210 degrees can jam.
- **Allow it during a pause.** A runout pause has its own steps. Left out until tested.

## Consequences

- The app now moves a machine and heats a nozzle, so it needs a visible confirmation each time.
- spooled starts to know which slot is loaded.
- The filament's nozzle temperature becomes a required setting for loading.

## Not in this feature

- Starting prints, or any action that heats the bed or chamber: [printer commands](../control/printer-commands.md).
- Naming spools on the printer: [slot write-back](slot-write-back.md).
- Drying: [humidity and drying](humidity-and-drying.md).

## How we know it works

- Without a nozzle temperature, nothing is sent.
- A second tap sends nothing.
- A printing printer shows the buttons off.
- On the real X2D, with the owner present: unload and load an AMS slot, then each external holder with a cheap filament, and read the report between steps.

## Open

- Does the X2D accept the same commands as Bambuddy's source for other models? Not tested.
- Should a pause be allowed? The owner decides after the first test.

## Sources

- Bambuddy: backend/app/api/routes/printers.py, backend/app/services/bambu_mqtt.py, CHANGELOG entries for issue 891 and for AMS-HT and H3C loading
- spooled: apps/api/src/application/use-case/get-printer-status.ts, docs/data-model.md, docs/making/printer.md in the fab repository
