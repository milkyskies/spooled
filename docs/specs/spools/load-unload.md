# Load and unload filament from the app

Loading pulls filament from a spool through the AMS to the nozzle. Unloading pulls it back out. Both heat the nozzle. A slot holding a spool is not the same as a slot being loaded: only one slot feeds each nozzle at a time, and the X2D has two nozzles.

With this feature, the owner unloads the loaded slot from the app, and an assistant loads or unloads one through the MCP tools. The app has no Load button: choosing a spool already sets the slot, and the next print loads the slot it needs by itself. An example from the shop. The owner changes from white PETG in A1 to black PETG in A2. The A1 tile on the Printer tab says "Left nozzle". The owner taps Unload A1, reads the question and taps Unload A1 again. The button turns to "Unloading A1…". Two minutes later the printer reports the left nozzle empty, and A1 says "Not loaded". The next print that uses A2 loads it.

Bambu Studio's Device tab has Load and Unload buttons, and Studio signs what it sends, so the printer obeys without Developer Mode. The [Studio driver](../control/through-studio.md) selects the slot and presses the button. The printer's own report of which slot each nozzle holds decides whether the command worked.

**Status.** built in spooled and the Studio driver (as built below); never pressed on the real Studio · **Owns.** unload from the app, load and unload from the assistants, and which slot each nozzle holds · **Needs.** the printer connection, the Studio driver on the owner's Mac · **Size.** medium

## Decision

Load and Unload go through Bambu Studio, like pause, resume and stop. The driver selects the slot on Studio's Device tab and presses Load or Unload. Nothing is sent to the printer by spooled itself.

Studio chooses the nozzle. The X2D's AMS is connected to one extruder, and Studio loads into that one. Studio offers a choice of nozzle only when a Filament Track Switch is fitted, and the owner has none. The external holders are fixed too: holder 254 feeds the left nozzle and holder 255 the right.

Studio chooses the temperature. It heats to the middle of the nozzle range of the filament set on the slot, and to the middle of the loaded filament's range when it unloads that first. spooled sends no temperature. A slot whose filament type Studio does not know is refused by Studio with a message, which spooled passes on.

A command is judged only by the printer's next reports. A load is confirmed when a nozzle reports filament fed from that slot. An unload is confirmed when no nozzle reports that slot any more. A fault the printer raises while the command waits fails it with the printer's words. No report within 5 minutes fails it as not confirmed.

Five minutes is several times the longest change seen. Studio's own estimate for one filament change on the X2D is 29 seconds for each of unload and load, and owners of the H2D report 76 seconds to 3 minutes 13 seconds for a whole change with purging. The first real timings may shorten it.

A command that timed out is never offered again from the phone. The printer may still be heating or feeding, and a second press would start over. A failure that is safe to repeat, such as an unreachable Mac, offers Retry.

One command waits at a time, shared with pause, resume and stop. Both buttons ask once before anything is sent, because both heat the nozzle.

## Behaviour

1. **Which slot is loaded.** The Printer tab draws A1 to A4 and the external spool as tiles. A tile names the nozzle the slot is loaded on, from the printer's latest report, and the tile's panel holds Unload when the slot is loaded. Before the printer has reported its nozzles, it says "The printer has not said what is loaded".
2. **Which button.** A loaded slot shows Unload A2. Any other slot shows no button, only "Not loaded". While a print runs or is paused, while the printer is not reporting, or without printer control set up, Unload is off and the reason shows under it.
3. **The question.** A tap on Unload in the tile's panel opens the question: "Unload A2? The printer heats the nozzle, cuts the filament and pulls it back. It takes a few minutes and only the printer's screen can stop it. Stay at the printer." Cancel sits first. Only the second tap of Unload A2 sends it.
4. **Pending.** The button reads "Unloading A2…", and every printer control is off until the command settles. An assistant's load shows "Loading A2…" under the slot's "Not loaded" line.
5. **Confirmed.** The command ends when the printer's report shows the change. The slot line changes with it.
6. **Failed.** The message and its fix show under the slot. Retry shows only for a failure that is safe to repeat.
7. **Assistants.** The MCP tools LoadSlot and UnloadSlot take a slot and return the same command record as PausePrint. Their descriptions say to load or unload only when the owner asked for it in the conversation. GetPrinterCommand reads how it ended, and GetPrinterStatus carries `feeds`, the slot each nozzle holds.

## The Studio route

These are the elements in Studio's accessibility tree, seen read-only on 2026-12-04 with the printer idle after a print. The AMS panel is a web view, so its slots and buttons are real buttons there.

| Element | In the tree |
|---|---|
| AMS slot A2, holding PETG | `AXButton "A2 PETG"`, after its name `AXButton "A2"`, which re-reads the spool's RFID and is never pressed |
| An empty slot | `AXButton "A1"`, after its name `AXButton "A1"` |
| The external holder | `AXButton "Ext PLA"`, after a static text "Ext" |
| Which external holder shows | `AXButton "AMS 254"` and `AXButton "AMS 255"` above the panel |
| Load | `AXButton "Load"` |
| Unload | `AXButton "Unload"` |

With no slot selected, Studio greys out both buttons with the help text "Choose an AMS slot then press "Load" or "Unload" button to automatically load or unload filament." During a print the help text is "The printer is busy with another print job." The driver passes either on as the reason.

Load and Unload open no confirmation in Studio's source. A filament of unknown type gets a warning with OK only, which fails the command with its text. A chamber that is too hot asks to continue only on printers with a nozzle rack.

## Edge cases

| Situation | What happens |
|---|---|
| A print is running | Unload is off with "A print is running". Studio greys out its own buttons too |
| A print is paused | Unload is off. Studio allows loading the external holder during a pause, but a runout pause has its own steps on the printer's screen |
| The slot is already loaded | The button is Unload. An assistant's load is refused with "A1 is already loaded" |
| Unload of a slot that is not loaded | Refused with "A1 is not loaded" |
| Unload before the printer has reported its nozzles | Refused with "The printer has not said which slot is loaded", because nothing could confirm it |
| Load of an empty slot | Studio greys out Load with "The selected slot is empty." and the command fails with it |
| Load while another slot holds the same nozzle | Studio and the printer cut and pull back the old filament first. The command is confirmed when the nozzle reports the new slot |
| The owner taps twice, or two phones tap at once | The second is refused with "Another command is still waiting for the printer" |
| The printer raises a fault while loading, such as filament that does not reach the nozzle | The command fails with the fault's code and Bambu's sentence. Faults already listed before the press do not count |
| No report shows the change within 5 minutes | "The printer did not report the filament moved", with no Retry |
| The Mac with Studio is asleep | "The Mac with Bambu Studio is not reachable", with Retry |
| spooled restarts during a load | The pending command is settled as failed with kind ServerRestarted and retry never, since the load may still run. The slot lines follow the printer's next report |
| The owner loads on the printer's screen | The slot lines follow the report. No command record changes |
| The printer reports a tray spooled cannot name | That nozzle shows as not loaded from any listed slot |

## Errors

| Failure | What the owner is told | Retry |
|---|---|---|
| Studio greys out the button | Studio's own reason, such as "The selected slot is empty." | after a fix |
| Studio answers with a message | "Studio answered: " and its text | after a fix |
| The printer raises a fault while the command waits | "The printer reported a fault: " with the code and Bambu's sentence | after a fix |
| No report shows the change | "The printer did not report the filament moved" | never |
| The slot or button is missing from the Device tab | "Studio's Device tab shows no slot A2", and the self-check alert | never |
| Studio is not running, or the Mac is asleep | As for every command through Studio | safe or after a fix |

## How spooled knows which slot is loaded

The X2D reports each extruder under `device.extruder.info`. Extruder 0 is the right nozzle and extruder 1 the left. Its `snow` field is the tray it feeds from: the AMS id times 256 plus the slot, with 255 and 254 for the external holders. Bit 1 of its `info` field says filament is in the extruder. A nozzle with that bit clear holds nothing, whatever `snow` still says. Bambu Studio reads the same fields (`ExtderSystemParser::ParseV2_0`). The top-level `ams.tray_now` describes one-nozzle printers only.

The printer sends only what changed, so each nozzle keeps the last tray and the last bit it reported. A nozzle that has reported neither is left out.

## Alternatives

- **Developer Mode and an unsigned command.** It needs LAN Only Mode, which cuts off Bambu Handy and the cloud. The owner chose Studio instead.
- **Send a temperature, as Bambuddy does.** Studio already picks it from the slot's filament, and sending one would need a command Studio does not offer.
- **Trust the press.** A press Studio swallowed would show as done, and a load that jammed would show as loaded.

## Consequences

- The app unloads filament and heats a nozzle, behind a question each time. Only an assistant loads.
- spooled knows which slot each nozzle holds, for the card and for the assistants.
- Load and unload stop while the Mac sleeps, like every command through Studio.

## Not in this feature

- Setting a slot's filament in Studio: [slot write-back](slot-write-back.md).
- Releasing a spool from a slot when it is taken out: [slot release wait](slot-release-wait.md).
- Drying: [humidity and drying](humidity-and-drying.md).
- Stopping a load once it has started. Studio has an abort for it, but the app does not offer one.

## How we know it works

- Tests of the driver against the saved Device tab: the slot pressed is the slot and not its name, Load and Unload pressed after it, the greyed-out reason passed on, a print refused, a missing slot, and a confirmation answered.
- Tests in spooled with a fake driver: a load confirmed by a nozzle report, an unload confirmed when no nozzle reports the slot, the 5-minute timeout with no retry, a fault while loading, refusals while printing, for a loaded slot and for an unload with no nozzle report, and a load refused while a pause waits.
- Tests of the report: `snow` and the filament bit read per nozzle, and a partial report leaving both alone.
- Tests of the app: which nozzle shows, Unload only on a loaded slot and no button on any other, an assistant's load shown pending, the question, Cancel sending nothing, the pending label, and no Retry after a timeout.
- On the real X2D with the owner at the printer: unload and load one AMS slot, then the external holder, and read the report between steps. None of this has been tried.

## Open

- Whether pressing a slot's accessibility button selects it and enables Load and Unload. Only the page with no slot selected has been seen.
- Which external holder Studio's single Ext stands for, 254 or 255. spooled treats Ext as holder 255, the right nozzle. A load of the other one would time out.
- Whether the X2D sets bit 1 of `info` as Studio's source reads it. Not seen in a saved report yet.
- How long a load and an unload take on our X2D, to shorten the 5 minutes.

## Sources

- Bambu Studio at commit 0fb12db: `DevExtruderSystem.cpp` (`ParseV2_0`), `DevFilaSystem.cpp`, `DevDefs.h`, `StatusPanel.cpp` (`sGetSwitchInfo`), `DeviceWeb/ViewModels/DevicePage/AmsControlWeb/ViewModel.cpp`, `DeviceManager.cpp` (`command_ams_change_filament`), `resources/profiles/BBL/machine/fdm_machine_common.json`
- Bambu forum threads on H2D filament change times
- spooled: apps/studio-driver/src/application/use-case/slot-feed.ts, apps/studio-driver/fixtures/device-idle.tree.md, apps/api/src/application/use-case/send-printer-command.ts, apps/api/src/domain/services/printer-command-effect.ts, apps/api/src/infrastructure/printer/report.ts, apps/web/src/features/now/components/slot-feeds.tsx
