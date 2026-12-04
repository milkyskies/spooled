# Name the spool on the printer and read it back

A slot on the printer's screen shows a material, a colour and a filament name. For a spool that is not Bambu's, nobody sets those on the printer unless the owner types them in. Before this feature spooled only listened: it read what the printer said about a slot and kept its own record of which spool sat there.

Now spooled also tells the printer, through Bambu Studio. The owner picks the black PETG for slot A2 on the phone and taps "Set on printer too". The Studio driver opens A2's AMS Materials Setting on Studio's Device tab and sets the slot to the spool's preset, and Studio sends the printer the preset's filament id, material and temperature range. Then spooled watches the printer's own reports of A2 and says whether the slot took them. Bambuddy taught the two steps: its issue 2582 was a spool that never showed up in Bambu Studio, and its issue 2987 was a colour that a firmware stored as zeros while reporting success.

The write changes only what the slot displays and what the printer uses to pick settings. It moves nothing and heats nothing.

**Status.** built, untried on the real Studio and printer · **Owns.** writing a spool's preset to a slot, and confirming from the printer's reports that the slot took it · **Needs.** the printer connection and the [Studio driver](../control/through-studio.md) on the Mac · **Size.** medium

## Decision

Every write goes through Bambu Studio by way of the Studio driver's `slot-set` command. spooled sends the printer nothing itself, and Developer Mode stays off. The route is Studio's Device tab, the slot's pencil, AMS Materials Setting, its Filament field and Select Filament, then Confirm. The driver checks the field's exact preset name in Studio's accessibility tree before Confirm.

Studio closing its popup proves nothing. The printer's next reports of the slot are the proof, as with pause and resume. spooled gives the printer 20 seconds after Studio closed the popup, the same window as pause, resume and stop. The printer reports a tray within a second or two of a change, so 20 seconds leaves room for a slow report and still answers the owner quickly.

A write happens only when the owner or an assistant asks for one, or when the owner taps Retry. A change in the printer's report never causes a write. That rule keeps spooled from fighting the printer's screen, which Bambuddy's issue 3434 shows is easy to do.

## What the printer must report

| Value | Where it comes from | Compared |
|---|---|---|
| Filament id, `tray_info_idx` | The preset's `filament_id` | Always |
| Material, `tray_type` | The filament's material in spooled | When spooled lists the preset |
| Temperature range, `nozzle_temp_min` and `nozzle_temp_max` | The filament's limits in spooled, which the preset carries since the [preset sync](studio-preset-sync.md) | When spooled holds limits and the report carries a range |
| Colour, `tray_color` | Studio leaves the slot's colour as it was | Only for a colour that came back as zeros |

The filament id answers the draft's question about spools that are not Bambu's. Studio sends the printer the user preset's own `filament_id` as `tray_info_idx`. For a preset spooled built, that id is the filament's studio id, a P and seven hexadecimal digits. For a preset the owner saved by hand, Studio gave it the same kind of id. The X2D reports it back unchanged: a slot set to a user preset reported `tray_info_idx` P80e8cc0 with `nozzle_temp_min` 240 and `nozzle_temp_max` 250. No table of generic Bambu ids is needed, and the owner enters nothing per filament.

## Behaviour

1. The owner picks a spool for A2 on the phone. Choosing it saves the spool as the slot's manual choice, as before.
2. The spool sheet offers "Set on printer too · A2". The Set filament list on the Now page also sets a slot by preset name.
3. spooled picks the spool's preset as Studio shows it: the filament's only studio filament, or the one for the nozzle size fitted now. It records the spool in A2 again without learning the tray, because the values A2 reports now belong to the spool that was there before.
4. The phone shows "Setting A2…" while the write is pending.
5. A report of A2 shows the preset's filament id and material, and the range when compared: the phone shows "A2 is set to PETG black @BBL X2D 0.4 nozzle".
6. No such report within 20 seconds: the phone shows why, with Retry when retrying is safe.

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
| The driver's own kinds | Studio has no such slot or preset, a dialog stayed open, or Studio hid Confirm during a print | The driver's message | As the driver says |

A colour that came back as zeros fails at once, because waiting will not bring it back. The other kinds wait for the whole window, since a partial report can lag behind.

## Edge cases

| Situation | What happens |
|---|---|
| The report that follows a spool write shows the new filament | spooled sees the filament id it wrote and keeps the owner's spool as a manual choice. It does not start the automatic match |
| The report shows another filament than the one written | The automatic match runs as before |
| The owner changes the slot on the printer's screen afterwards | The report changes, and the match runs as before |
| The slot feeds the running print | Studio hides Confirm and shows a tip. The driver fails the write as PrinterRefused, with "wait until the print has finished" |
| The AMS slot is empty | spooled refuses before Studio is touched: "A2 holds no spool, so there is nothing to name on the printer" |
| The external holder | The X2D has two holders and Studio's Device tab shows one "Ext". spooled reads it back as `external` |
| The same spool is written again | Studio sends the same values. spooled confirms on the first report that arrives after the write began, since the values match |
| Another Studio job is pending | spooled refuses with StudioJobWaiting. One Studio job runs at a time |
| The filament has presets for two nozzle sizes and both are fitted, or neither | spooled refuses and names the presets, so the owner or the assistant names one |
| The server restarts during a write | The write is kept in Postgres. At start the server settles it as failed with kind ServerRestarted and retry safe. The slot's stored report shows what the printer holds |
| The MCP server on stdio | It runs no printer listener, so its writes end as NotConfirmed. Assistants use the tools at `/mcp` |

## For assistants

- `SetStudioSlot` takes `{ slot, preset }` or `{ slot, spoolId }` and returns the Studio job. The job's `readBack` holds the spool, the values wanted, the slot's report before the write, and its latest report since.
- `ListStudioSlotWrites` returns the latest write of each slot, pending, confirmed or failed, and keeps it across a restart. `GET /api/studio/slots` answers the same list.
- `GetStudioJob` still returns the latest Studio job of any kind.

## Alternatives

- **Send the setting over MQTT.** Fewer steps, but the X2D takes no unsigned command while Developer Mode is off, and Developer Mode stays off.
- **Write on every change of the printer's report.** Bambuddy did this and the printer refused it each time during a print.
- **Skip the read-back.** Simpler, but a refused or half-stored write would look like success.

## Consequences

- The printer's screen and Bambu Studio show the spool the owner chose.
- Each slot has a write state on the phone: setting, set, or failed.
- The write may reset the slot's pressure advance selection. Not checked. See [pressure advance](pressure-advance.md).

## Not in this feature

- Comparing material before the pick: [wrong material warning](wrong-material-warning.md).
- Loading or unloading the filament itself: [load and unload](load-unload.md).
- Re-reading a Bambu tag.

## How we know it works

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
- spooled: apps/api/src/application/use-case/studio-jobs.ts, apps/api/src/domain/services/slot-read-back.ts, apps/api/src/application/use-case/apply-tray-report.ts, docs/data-model-phase-2.md part G
