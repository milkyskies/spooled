# One recipe for each filament

A filament's settings live in three places: spooled, Bambu Studio's presets, and the filament name on the AMS slot. The slicing script reads spooled, the owner sees Studio, and the printer reports the slot's name.

On 2026-12-01 the three disagreed. spooled sliced black ELEGOO PETG at 245 °C, while the Studio preset on slot 2 printed at 255 °C. Syncing the slots in Studio could swap one for the other. With this feature, spooled holds the recipe, a script copies it into Studio, and the sliced file and the slot carry the same name.

Today spooled keeps a base preset name, a nozzle temperature, bed temperatures and limits for each filament. Fan, flow and retraction come from Bambu's preset, and a changed value has nowhere to go. A slot's reported identifier is kept but does not name a filament.

**Status.** the owner agreed to the plan, not built · **Owns.** what a filament's recipe holds, how it reaches Studio, and how a slot's identifier names a filament · **Needs.** nothing to make the filaments. The printer connection to recognise a slot · **Size.** large

## Decision

Decided by the owner on 2026-12-01: recipes change only through spooled, never in Studio.

The plan the owner agreed to:

- spooled holds the whole recipe: the base preset, the temperatures, and any fan, flow or retraction value that differs from the base preset.
- Each filament has a Studio identifier of its own, kept in spooled. Black and white ELEGOO have one each, so the identifier also tells the colour.
- A script in fab makes one Studio filament for each filament in spooled.
- The slicing script uses the same filament, so the sliced file, Studio and the slot agree.
- spooled reads the slot's identifier and knows the filament.

A Studio filament must stand alone. A preset that builds on a Bambu preset keeps Bambu's identifier and is not offered for a slot (read in Studio's source). The generated filament therefore carries every value of its base preset.

## Behaviour

1. The owner tells Claude "ELEGOO, 250 °C". Claude changes the filament in spooled.
2. Claude runs the script, and Studio gets the new recipe.
3. The owner loads a spool and picks its filament name for the slot in Studio.
4. The printer reports the identifier, and spooled shows the filament on the slot.
5. The owner opens a sliced plate. Studio shows the same filament name and asks nothing about modified values.

## Edge cases

| Situation | What happens |
|---|---|
| A preset was edited in Studio | The script shows the difference and asks before replacing it |
| Two spools of one filament are on the shelf | The slot's filament is known, and the owner picks the spool |
| The slot reports an identifier that spooled does not know | Today's matching by material and colour is used |
| A filament has no recipe for the fitted nozzle | No Studio filament is made, and the slicing script stops as it does today |
| Two colours of one product share a recipe | Two Studio filaments with the same values |
| Bambu changes the base preset in an update | The script shows the changed values, and the saved slices are marked old as today |
| A value lies outside the filament's limits | The script refuses, as the slicing script does today |
| A filament is renamed in spooled | Its identifier stays, and only the shown name changes |
| A filament is deleted in spooled | Its Studio filament is listed as left over, and the owner removes it |
| Studio is open when the script runs | Nothing is written into its folder. The owner imports the file, or quits Studio first |
| Studio syncs user presets to the Bambu account | Expected. The generated filaments hold no private details |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| spooled does not answer | The script uses its saved copy and says how old the copy is | Studio's filaments |
| Studio refuses the file | The name of the filament and Studio's reason | The old filament |
| The identifier is already used by another filament | Both names, and nothing is written | Both filaments |

## Alternatives

- **Keep recipes in Studio.** The slicing script would have to read Studio's user folder on one Mac, and spooled could not name a slot's filament.
- **Edit in both places and merge.** This is what went wrong on 2026-12-01.
- **One Studio filament for each product line.** Fewer names in the slot menu, but the slot's report would not tell the colour apart.
- **Generic names on slots.** Simple, and a slot sync then replaces the recipe.

## Consequences

- One place to change a recipe, and agents and the owner use the same one.
- Syncing the slots in Studio should become safe.
- The slot menu grows with each filament.
- A base preset's update has to be taken over by running the script.

## Not in this feature

- Setting a slot's filament from spooled: [name the spool on the printer](slot-write-back.md).
- Pressure advance: [pressure advance values](pressure-advance.md).
- Starting a print: [start print](../control/start-print.md).

## How we know it works

- Done on 2026-12-01: a generated file was imported in Studio, Studio kept the identifier, the owner set slots 1 and 2 to it, and the printer reported it for both.
- A recipe changed in spooled reaches the Studio filament and the next slice.
- Syncing the slots keeps the recipe.
- Opening a sliced plate raises no question about modified values.
- The filament survives a restart of Studio, and a second import replaces it.
- A slot with a known identifier shows its filament in spooled.

## Open

- Does a new recipe reach Studio by an import, or by files written while Studio is closed? The builder tests both.
- Which settings beyond fan, flow and retraction need a place? The builder lists what differs between presets.

## Sources

- Bambu Studio: src/libslic3r/Preset.cpp, src/libslic3r/PresetBundle.cpp, src/slic3r/GUI/CreatePresetsDialog.cpp, src/slic3r/GUI/AMSMaterialsSetting.cpp (read on GitHub's main branch, which may differ from version 02.09)
- spooled: apps/api/src/infrastructure/db/schema.ts
- fab: tools/print/plate.py, tools/print/presets.py, tools/print/limits.py
