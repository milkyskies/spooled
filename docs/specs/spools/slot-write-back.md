# Name the spool on the printer and read it back

A slot on the printer's screen shows a material, a colour and a filament name. For a spool that is not Bambu's, nobody sets those on the printer unless the owner types them in. Before this feature spooled only listened: it read what the printer said about a slot and kept its own record of which spool sat there.

Now spooled also tells the printer, through Bambu Studio, by itself. The owner picks the black PETG for slot A2 on the phone, and spooled sets A2 on the printer in the same step. The Studio driver opens A2's AMS Materials Setting on Studio's Device tab and sets the slot to the spool's preset, and Studio sends the printer the preset's filament id, material and temperature range. Then spooled watches the printer's own reports of A2 and says whether the slot took them. Bambuddy taught the two steps: its issue 2582 was a spool that never showed up in Bambu Studio, and its issue 2987 was a colour that a firmware stored as zeros while reporting success.

The write changes only what the slot displays and what the printer uses to pick settings. It moves nothing and heats nothing.

**Status.** built, untried on the real Studio and printer. The automatic write replaced the "Set on printer too" and "Set filament" buttons on 2026-12-04 · **Owns.** writing a spool's preset to a slot, deciding when a spool needs the write, and confirming from the printer's reports that the slot took it · **Needs.** the printer connection and the [Studio driver](../control/through-studio.md) on ceres, reached through STUDIO_DRIVER_URL · **Size.** medium

## Decision

Every write goes through Bambu Studio by way of the Studio driver's `slot-set` command. spooled sends the printer nothing itself, and Developer Mode stays off. The route is Studio's Device tab, the slot's pencil, AMS Materials Setting, its Filament field and Select Filament, then Confirm. The driver checks the field's exact preset name in Studio's accessibility tree before Confirm.

Studio closing its popup proves nothing. The printer's next reports of the slot are the proof, as with pause and resume. spooled gives the printer 20 seconds after Studio closed the popup, the same window as pause, resume and stop. The printer reports a tray within a second or two of a change, so 20 seconds leaves room for a slow report and still answers the owner quickly.

A write happens when the owner or an assistant assigns a spool to a slot, from the Printer tab, the spool's page or the MCP tool `LoadSpool`. spooled skips the write when the printer's latest report of the slot already shows the spool's preset filament id and material, because the write would change nothing. A write also happens when an assistant calls `SetStudioSlot` or the owner taps Retry. A change in the printer's report never causes a write. A spool the listener matched from the printer's own report needs no write either, since the printer already holds it. That rule keeps spooled from fighting the printer's screen, which Bambuddy's issue 3434 shows is easy to do.

The owner decided on 2026-12-04 that choosing a spool sets the slot. The separate Set buttons made setting the printer a second step for one intent.

## What the printer must report

| Value | Where it comes from | Compared |
|---|---|---|
| Filament id, `tray_info_idx` | The preset's `filament_id` | Always |
| Material, `tray_type` | The filament's material in spooled | When spooled lists the preset |
| Temperature range, `nozzle_temp_min` and `nozzle_temp_max` | The filament's limits in spooled, which the preset carries since the [preset sync](studio-preset-sync.md) | When spooled holds limits and the report carries a range |
| Colour, `tray_color` | Studio leaves the slot's colour as it was | Only for a colour that came back as zeros |

The filament id answers the draft's question about spools that are not Bambu's. Studio sends the printer the user preset's own `filament_id` as `tray_info_idx`. For a preset spooled built, that id is the filament's studio id, a P and seven hexadecimal digits. For a preset the owner saved by hand, Studio gave it the same kind of id. The X2D reports it back unchanged: a slot set to a user preset reported `tray_info_idx` P80e8cc0 with `nozzle_temp_min` 240 and `nozzle_temp_max` 250. No table of generic Bambu ids is needed, and the owner enters nothing per filament.

## Behaviour

1. The owner taps A2 on the Printer tab and picks a spool under Change spool, or puts the spool in A2 from its own page. An assistant calls `LoadSpool`. Each saves the spool as the slot's manual choice, as before.
2. spooled picks the spool's preset as Studio shows it: the filament's only studio filament, or the one for the nozzle size fitted now.
3. The printer's latest report of A2 already shows the preset's filament id and material: spooled records the spool, learns the tray as before, and sends nothing. The tile shows a tick.
4. The report shows something else: spooled records the spool without learning the tray, because the values A2 reports belong to the spool that was there before. It starts the write before it answers, so the tile shows "Setting…" at once.
5. The driver answers Busy, because another Studio command is running: spooled tries again three times, five seconds apart. Another spooled Studio job still pending is waited out the same way.
6. A report of A2 shows the preset's filament id and material, and the range when compared: the tile shows a tick, "On printer".
7. No such report within 20 seconds, or Busy after the last try: the tile shows "Not set", and the failure stands under the AMS with its fix, and Retry when retrying is safe.

A slot's state stays until its next write. Another Studio job, such as a preset import, does not hide it.

## Errors

Each failure carries the app's failure shape, `{ kind, message, retry, fix, detail }`, and the failure log keeps it. `detail` names the values the printer reported and the values wanted.

| Kind | When | What the owner is told | Retry |
|---|---|---|---|
| SlotUnchanged | The last report shows the filament the slot held before | "The printer kept PLA in A2" | safe |
| SlotWrongFilament | The last report shows a filament that is neither the old one nor the new one | "A2 came back as PLA, not PETG black @BBL X2D 0.4 nozzle" | safe |
| SlotColourLost | The slot took the filament, but a colour it had came back as zeros | "A2 took PETG black @BBL X2D 0.4 nozzle, but its colour came back as 000000" | after-fix: set the colour on the printer's screen or in Studio |
| SlotTemperaturesDiffer | The slot took the filament with another range than spooled holds | "A2 took … with 190–230 °C, not 220–260 °C" | after-fix: sync the presets to Studio first |
| NotConfirmed | No report of the slot arrived after the write | "The printer sent no report of A2 after Studio set it to …" | safe |
| Busy | The driver still answered Busy after three tries five seconds apart | The driver's message | safe |
| BadRequest | The spool cannot be named on the printer: its filament has no Studio preset, its presets fit two nozzle sizes, or an AMS slot reports no spool | The reason, such as "A2 holds no spool, so there is nothing to name on the printer" | after-fix |
| The driver's own kinds | Studio has no such slot or preset, a dialog stayed open, or Studio hid Confirm during a print | The driver's message | As the driver says |

A colour that came back as zeros fails at once, because waiting will not bring it back. The other kinds wait for the whole window, since a partial report can lag behind.

## Edge cases

| Situation | What happens |
|---|---|
| The report that follows a spool write shows the new filament | spooled sees the filament id it wrote and keeps the owner's spool as a manual choice. It does not start the automatic match |
| The report shows another filament than the one written | The automatic match runs as before |
| The owner changes the slot on the printer's screen afterwards | The report changes, and the match runs as before |
| The slot feeds the running print | Studio hides Confirm and shows a tip. The driver fails the write as PrinterRefused, with "wait until the print has finished" |
| The AMS slot is empty | spooled refuses before Studio is touched: "A2 holds no spool, so there is nothing to name on the printer". An automatic write shows that refusal on the tile as a failed write |
| The slot already reports the spool | No write. The tile shows the tick from the report |
| The listener matched the spool from the printer's report | No write, because the report is where the match came from |
| The second external holder, Ext 2 | Studio's Device tab shows one Ext, so spooled cannot set Ext 2. The spool is recorded and nothing is sent |
| Another spooled Studio job is pending when a spool is assigned | The write waits, trying three times five seconds apart. After that the failure log keeps a Busy failure, and `SetStudioSlot` retries it |
| The external holder | The X2D has two holders and Studio's Device tab shows one "Ext". spooled reads it back as `external` |
| The same spool is written again | Studio sends the same values. spooled confirms on the first report that arrives after the write began, since the values match |
| Another Studio job is pending when an assistant calls `SetStudioSlot` | spooled refuses with StudioJobWaiting. One Studio job runs at a time |
| The filament has presets for two nozzle sizes and both are fitted, or neither | spooled refuses and names the presets, so the owner or the assistant names one |
| The server restarts during a write | The write is kept in Postgres. At start the server settles it as failed with kind ServerRestarted and retry safe. The slot's stored report shows what the printer holds |
| The MCP server on stdio | It runs no printer listener, so its writes end as NotConfirmed. Assistants use the tools at `/mcp` |

## For assistants

- `LoadSpool` sets the slot on the printer by itself, as the owner's choice does. `ListStudioSlotWrites` shows how that write ended.
- `SetStudioSlot` stays for retries and for naming a preset without a spool. It takes `{ slot, preset }` or `{ slot, spoolId }` and returns the Studio job. The job's `readBack` holds the spool, the values wanted, the slot's report before the write, and its latest report since.
- `ListStudioSlotWrites` returns the latest write of each slot, pending, confirmed or failed, and keeps it across a restart. `GET /api/studio/slots` answers the same list.
- `GetStudioJob` still returns the latest Studio job of any kind.

## Alternatives

- **Send the setting over MQTT.** Fewer steps, but the X2D takes no unsigned command while Developer Mode is off, and Developer Mode stays off.
- **Write on every change of the printer's report.** Bambuddy did this and the printer refused it each time during a print.
- **Skip the read-back.** Simpler, but a refused or half-stored write would look like success.
- **Keep a separate Set on printer button.** One more tap for the same intent, and a slot nobody set keeps the old spool's name on the printer.

## Consequences

- The printer's screen and Bambu Studio show the spool the owner chose.
- Each tile on the Printer tab has a write state: Setting…, On printer, Not set with its failure, or what the printer shows instead.
- A spool chosen while Studio is busy is set a few seconds later, not refused.
- The write may reset the slot's pressure advance selection. Not checked. See [pressure advance](pressure-advance.md).

## Not in this feature

- Comparing material before the pick: [wrong material warning](wrong-material-warning.md).
- Loading or unloading the filament itself: [load and unload](load-unload.md).
- Re-reading a Bambu tag.

## How we know it works

- Tests of the automatic write with the fake driver: a differing report sends the write and records the spool without learning the tray; a matching report sends nothing; Busy is tried again five seconds apart and fails as Busy after three tries; a refusal shows as a failed write; a spool the listener matched sends nothing.
- Tests with the fake driver: a matching report confirms; the old filament fails as SlotUnchanged; a zeroed colour fails as SlotColourLost; another range fails as SlotTemperaturesDiffer; silence fails as NotConfirmed; a spool write records the spool and lists the write by slot.
- Tests of the tray report: the report after a spool write keeps the owner's spool, and another filament starts the match.
- On the real X2D, with the owner watching: set A2 to a spooled preset, then set the external holder, then change A2 on the printer's screen.

## Open

- Should the driver also set the slot's colour from the spool? Studio's AMS Materials Setting has a colour swatch, but nobody has driven it, and the driver leaves the colour as it was. A spool whose colour differs from the slot's is confirmed by filament id alone.
- Does the X2D answer a Studio write during a print with Studio's tip, or does Studio let some slots change then? Not tested.
- Is 20 seconds right? The owner decides after the first real test.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py, backend/app/services/slot_preset_writer.py, CHANGELOG entries for issues 2582, 2987 and 3434
- Bambu Studio: AMSMaterialsSetting.cpp, which sends the preset's filament id, type, colour and temperature range on Confirm
- spooled: apps/api/src/application/use-case/studio-jobs.ts, apps/api/src/application/use-case/assign-spool.ts, apps/api/src/domain/services/slot-read-back.ts, apps/api/src/application/use-case/apply-tray-report.ts, docs/data-model-phase-2.md part G
