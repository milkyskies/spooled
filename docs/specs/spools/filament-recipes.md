# One recipe for each filament

A filament's settings live in three places: spooled, Bambu Studio's presets, and the filament name on the AMS slot. The slicing script in fab reads spooled, the owner sees Studio, and the printer reports the slot's identifier.

On 2026-12-01 the three disagreed. spooled sliced black ELEGOO PETG at 245 °C, while the Studio preset on slot 2 printed at 255 °C. Syncing the slots in Studio could swap one for the other. With this feature, spooled holds the recipe, a script in fab copies it into Studio, and the sliced file and the slot carry the same name and identifier.

Today spooled keeps, for each filament, a base preset and a nozzle temperature for each nozzle size, a bed temperature for each build plate, and limits. The slicing script already reads all of them. Fan, flow and retraction come from Bambu's preset, and a changed value has nowhere to go. A slot's reported identifier is kept, and spooled learns which filament a reported identifier, material and colour stand for once the owner picks a spool for them. The identifier itself names no filament.

**Status.** the owner agreed to the plan, not built · **Owns.** what a filament's recipe holds, the list spooled gives fab, and how a slot's identifier names a filament · **Needs.** nothing to make the filaments. The printer connection to recognise a slot · **Size.** large

## Decision

Decided by the owner on 2026-12-01: recipes change only through spooled, never in Studio.

The plan the owner agreed to:

- spooled holds the whole recipe: the base preset, the temperatures, and any fan, flow or retraction value that differs from the base preset.
- Each filament has a Studio identifier of its own, kept in spooled. Black and white ELEGOO have one each, so the identifier also tells the colour.
- A script in fab makes one Studio filament for each filament in spooled.
- The slicing script uses the same filament, so the sliced file, Studio and the slot agree.
- spooled reads the slot's identifier and knows the filament.

A Studio filament must stand alone. A preset that builds on a Bambu preset keeps Bambu's identifier and is not offered for a slot (read in Studio's source). The generated filament therefore carries every value of its base preset.

Proposal for how the pieces fit:

- **The identifier.** A capital P and seven hexadecimal digits, the shape Studio gives its own user filaments (read in Studio's source). spooled makes it from the filament's own id when the filament is created, and gives every existing filament one the same way. The identifier never changes, also when the filament is renamed, and two filaments never share one.
- **The Studio name.** The filament's name followed by the printer part of its base preset, such as "ELEGOO 高速 PETG ブラック @BBL X2D 0.4 nozzle". A rename in spooled changes the name and keeps the identifier.
- **The recipe values.** Each nozzle size of a filament holds a short list of values that differ from the base preset: flow ratio, lowest and highest fan speed, overhang fan speed, layers without the fan at the start, retraction length and retraction speed. Each has its own allowed range. More can be added to the list later.
- **The list for fab.** spooled lists every Studio filament, one for each filament and nozzle size with a base preset: its name, identifier, base preset, and every value spooled sets, under Studio's own setting names. The nozzle temperature covers the first layer too, and each build plate with a temperature gets its own. The script in fab reads this list, fills in the rest from the base preset, and writes one file to import.
- **The slot.** A slot that reports a filament's identifier is that filament. The owner's earlier picks and the nearest colour are used only for an identifier spooled does not know.

## Behaviour

1. The owner tells Claude "ELEGOO, 250 °C". Claude changes the filament in spooled.
2. Claude runs the script in fab, and the owner imports the new file in Studio.
3. The owner loads a spool and picks its filament name for the slot in Studio.
4. The printer reports the identifier, and spooled puts a spool of that filament on the slot.
5. The owner opens a sliced plate. Studio shows the same filament name and asks nothing about modified values.

On the filament's page in spooled, the owner sees the Studio name, the identifier and the recipe values for each nozzle size, and can change the values.

## Edge cases

| Situation | What happens |
|---|---|
| A preset was edited in Studio | The script shows the difference and asks before replacing it |
| Two spools of one filament are on the shelf | The slot's filament is known, and the owner picks the spool, as today |
| The slot reports an identifier that spooled does not know | The owner's earlier picks, then the nearest colour, as today |
| A filament has no base preset for the fitted nozzle | No Studio filament for that size, and the slicing script stops as it does today |
| Two colours of one product share a recipe | Two Studio filaments with the same values |
| Bambu changes the base preset in an update | The script shows the changed values, and the saved slices are marked old as today |
| A temperature lies outside the filament's limits | The script refuses, as the slicing script does today |
| A recipe value lies outside its range | spooled refuses it and names the range |
| A filament is renamed in spooled | Its identifier stays, and only the shown name changes |
| A filament is deleted in spooled | Its Studio filament is listed as left over by the script, and the owner removes it |
| Studio syncs user presets to the Bambu account | Expected. The generated filaments hold no private details |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| spooled does not answer | The script uses its saved copy and says how old the copy is | Studio's filaments |
| Studio refuses the file | The name of the filament and Studio's reason | The old filament |
| A new filament's identifier is already taken | Both names, and the filament is not saved | Both filaments |

## Alternatives

- **Keep recipes in Studio.** The slicing script would have to read Studio's user folder on one Mac, and spooled could not name a slot's filament.
- **Edit in both places and merge.** This is what went wrong on 2026-12-01.
- **One Studio filament for each product line.** Fewer names in the slot menu, but the slot's report would not tell the colour apart.
- **Generic names on slots.** Simple, and a slot sync then replaces the recipe.
- **spooled writes the whole Studio file.** spooled has no copy of Bambu's presets, which live on the Mac with Studio. fab already reads them.
- **Any Studio setting as a recipe value.** Free text would let a mistyped name or value through. A fixed list with ranges is checked, and grows when a value needs a place.

## Consequences

- One place to change a recipe, and agents and the owner use the same one.
- Syncing the slots in Studio should become safe.
- The slot menu grows with each filament.
- A base preset's update has to be taken over by running the script.
- fab's scripts change: see the pull request that builds this.

## Not in this feature

- Setting a slot's filament from spooled: [name the spool on the printer](slot-write-back.md).
- Pressure advance: [pressure advance values](pressure-advance.md).
- Starting a print: [start print](../control/start-print.md).

## How we know it works

- Done on 2026-12-01: a generated file was imported in Studio, Studio kept the identifier, the owner set slots 1 and 2 to it, and the printer reported it for both.
- A recipe changed in spooled reaches the list for fab.
- The same filament has the same identifier on every read, and two filaments never share one.
- A slot with a known identifier gets a spool of its filament in spooled. An unknown one is matched as today.
- Once fab is changed: the value reaches the Studio filament and the next slice, syncing the slots keeps the recipe, and opening a sliced plate raises no question about modified values.

## Choices to confirm

The owner was asleep when these were settled. Each is the choice easiest to undo.

- A new recipe reaches Studio by an import of the file, never by writing into Studio's folder. Writing while Studio is closed can come later.
- The recipe values are the seven named above. Adding one is a small change.
- The identifier comes from the filament's id in spooled, so it never needs to be chosen.
- The Studio name is the filament's name with the base preset's printer part.
- A reported identifier beats the owner's earlier picks for that slot report.
- Build plates without a temperature key known to fab (Supertack and 3D Effect) get no temperature in the list.

## Sources

- Bambu Studio: src/libslic3r/Preset.cpp, src/libslic3r/PresetBundle.cpp, src/slic3r/GUI/CreatePresetsDialog.cpp, src/slic3r/GUI/AMSMaterialsSetting.cpp (read on GitHub's main branch, which may differ from version 02.09)
- spooled: apps/api/src/infrastructure/db/schema.ts, apps/api/src/domain/services/match-tray.ts, apps/api/src/application/use-case/apply-tray-report.ts
- fab: tools/print/plate.py, tools/print/presets.py, tools/print/limits.py, tools/print/filaments.py
