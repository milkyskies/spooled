# Speed, light, temperatures and fans

The printer's screen lets the owner switch the chamber light, choose a speed mode, set the heaters and turn the fans up or down. Away from the printer, the same four things are what the owner wants most often: the light on before looking at the camera, a slower mode when a tall part wobbles, the nozzle warmed before the owner walks over to change a spool.

An example from the shop. The owner is at work, a PETG print is at layer 90, and the camera shows a dark chamber. The owner taps Light on. The card says "Turning the light on…", the Studio driver presses Lamp in Bambu Studio, and the next printer report shows the light on. Later a thin tower looks shaky, so the owner picks Silent. The printer's estimate gets longer and the finish time on the card moves with it.

Every command here goes through Bambu Studio by way of the Studio driver, the same route as pause, resume and stop ([commands through Bambu Studio](through-studio.md)). The X2D's Developer Mode stays off.

**Status.** built, not tried on the real printer · **Owns.** which settings the owner and the assistants can change, their limits and confirmations, and how the driver changes each one in Studio · **Needs.** the printer connection, the Studio driver on the owner's Mac · **Size.** medium

## Decision

Four kinds of command, each judged by the printer's next status report like pause, resume and stop.

1. **Light.** On or off. The report's `lights_report` entry `chamber_light` decides.
2. **Speed.** Silent, Standard, Sport and Ludicrous, only while a print runs or is paused. The report's `spd_lvl`, 1 to 4, decides.
3. **Temperatures.** A target for the left nozzle, the right nozzle, the bed or the chamber, in whole degrees, 0 for off. Only while no print runs. The heater's reported target decides.
4. **Fans.** The part cooling fan, the left and right auxiliary fans and the exhaust fan, in steps of ten percent. The fan's percent in `device.airduct.parts` decides, within 7 percent.

spooled refuses a command before it reaches the driver when the printer's last report rules it out: a light already in that state, a speed during no print, a temperature during a print, a fan the printer does not list. A temperature above the printer's limit is refused: 300 °C for a nozzle, 120 °C for the bed and 65 °C for the chamber, from Studio's printer file for the X2D. A nozzle target above the safe maximum of the filament in that nozzle is refused with the filament's name and its maximum. spooled knows which filament is in a nozzle from the report's `device.extruder.info`, whose `snow` names the tray, and from the spool spooled records in that slot.

The assistants Moss and Muse get the same four commands as tools, with the same refusals. This replaces the earlier proposal that these settings stay closed to assistants.

## Behaviour

**Pending.** A tapped control shows what it waits for, such as "Setting the bed to 60 °C…", and every control on the card is disabled until the command settles. No report showing the effect within 20 seconds fails the command with "Studio didn't get the command through" and a Retry button.

**Light.** One button, Light on or Light off, from the reported state. Turning the light off while a print runs asks first: "Without light, AI print detection such as spaghetti detection stops working. Turn the light off?" Keep it on sits first. Studio asks the same when its Lamp is pressed during a task, and the driver answers Studio with "Still turn it Off" only for an off command.

**Speed.** Four buttons while a print runs or is paused, with the reported level marked. Silent and Standard send at once. Sport and Ludicrous ask first: "Sport raises the flow and may pass a filament's flow limit. The finish time changes with the speed." After a change, the finish time on the card is wrong until the printer reports a new remaining time.

**Fans.** Each reported fan shows its percent with a minus and a plus. One tap moves the fan from its nearest ten percent step by one step, with no confirmation. The print's own instructions may set a fan again at the next layer, so a hand setting can be overwritten while the print runs.

**Temperatures.** Outside a print, each reported heater shows its temperature, a field for the target, Heat, and Off while it heats. The field refuses a number above the printer's limit before anything is sent. Heat asks first and names what will happen: "The bed heats to 60 °C and stays hot until someone turns it off." Off sends at once. A heater stays at its target until someone changes it.

## How the driver does it

Studio 02.09 draws its Device tab's controls as a web page, so Lamp, Fan, the speed button (labelled with the speed in percent, such as "100%") and the four "Set Temperature" fields are in the accessibility tree. The windows those buttons open are drawn, and the driver reads them from a screenshot, as it reads the print dialog.

- **Light.** The driver presses Lamp. A dialog with "Keep it On" and "Still turn it Off" gets Still turn it Off for an off command. For an on command the same dialog means the light was on: the driver presses Keep it On and fails with BadRequest.
- **Speed.** The speed button's percent names the current level: 50 Silent, 100 Standard, 124 Sport, 166 Ludicrous. The driver presses the button, reads the four level names from the popup, and clicks the bar halfway between the current level and the next one, once per level. Studio sends each level as it is reached, so Silent to Sport passes through Standard. Escape closes the popup.
- **Temperatures.** The nozzle fields follow a static "L" or "R". The bed and chamber fields follow them, bed first. The driver focuses the field, selects its text, types the target and reads the field back. Only when the field shows exactly the target does it press Enter. A field showing other digits gets its earlier target back before Enter, because the field also commits when it loses the focus. Studio's limit warning under the field, or any dialog after Enter, fails the command with Studio's words, and the driver closes such a dialog with Cancel.
- **Fans.** The driver presses Fan and reads the popup. Each fan's name is drawn above its percent: Parts, Left(Aux) or Left(Heating), Right(Aux) or Right(Filter), and Exhaust, from Studio's printer file for the X2D. Minus and plus sit 65 points either side of the percent. The driver clicks one of them once per ten percent, answers Studio's first "Changing fan speed during printing" warning with Change Anyway, reads the percent back and closes the popup with Escape.

`GET /health` on the driver adds `lamp`, `fan`, `speed` and `temperatures` to `controls`.

## Edge cases

| Situation | What happens |
|---|---|
| A temperature is asked for while a print runs or is paused | Refused: "Change the temperature in the slicer, or stop the print". Nothing reaches the driver |
| A nozzle target is above the filament's maximum | Refused: "Elegoo PETG in the left nozzle is safe up to 260 °C, below 280 °C". Nothing reaches the driver |
| The nozzle's slot or spool is not known to spooled | Only the printer's limit applies |
| The chamber is set to 40 °C or more while the air duct is in cooling mode | Studio asks whether to switch to heating mode. The driver answers Cancel and the command fails with Studio's words |
| A fan the printer does not list | No control on the card. A direct call is refused |
| A fan's step is answered with Studio's warning about changing fans during a print | The driver presses Change Anyway. Studio asks once per Studio session |
| The speed button shows a percent that names no level | The command fails as BadRequest and nothing is clicked |
| The light is turned on and Studio asks to turn it off | The driver keeps it on and the command fails: the light was already on |
| The print ends while a speed command waits | The report never shows the level, so the command times out. The failure is not shown once the speed buttons are gone |
| A report shows a setting changed with no command pending, such as the light switched on the printer's screen | Nothing changes in the command record. The card follows the report |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The printer refuses or Studio says no | Studio's words, such as "The maximum temperature cannot exceed 65" | The failed command, without Retry |
| No report shows the effect in 20 seconds | "Studio didn't get the command through" | The failed command, with Retry |
| A temperature field shows other digits than typed | "Studio's bed field showed 552 instead of 55, so nothing was sent" | The failed command, with Retry |
| Studio's fan control shows another percent after the clicks | The fan and the percent Studio shows | The failed command, with Retry |
| A control is gone after a Studio update | The driver's reason, and the self-check's phone alert | The failed command |
| A limit rules the command out | The limit in words, nothing sent | Nothing new |

## Alternatives

- **Developer Mode.** Signs nothing and needs LAN Only Mode, which cuts off Bambu Handy and the cloud. The owner chose Studio instead.
- **A free G-code box.** One mistyped line can move the head into the bed.
- **A slider for fans.** Harder to hit on a phone, and Studio moves fans in ten percent steps anyway.
- **Dragging the speed thumb.** One command for any jump, but cua-driver's drag on Studio's drawn control is untried, and a click per level is what Studio itself offers.

## Consequences

- The card gains a light button, speed buttons during a print, fan steps and the heaters outside a print.
- A heater set from the phone stays hot until someone turns it off. The card shows Off while it heats.
- The finish time on the card is less certain whenever the speed is other than Standard.
- The assistants can heat a nozzle and turn the light off. Their tool descriptions say to do so only when the owner asked.

## Not in this feature

- Switching the air duct between cooling and heating, and drying the filament in the AMS: [humidity and drying](../spools/humidity-and-drying.md).
- Preheating before a print starts: [starting a print](start-print.md).
- Which speed a design should print at. That belongs to the slicer settings in the fab repository.

## How we know it works

- Driver tests against the recorded Device tab and drawn popups: Lamp with and without Studio's warning, each temperature field found by its L and R, a mistyped field restored before Enter, Studio's limit warning, a dialog after Enter, speed clicks up and down, a speed percent of no level, fan steps, the fan warning and a missing fan.
- spooled tests: each command confirmed only by its report, a fan within one level, the refusals during and outside a print, the printer's limits and the filament's maximum.
- On the real X2D with the owner watching: none of this has been tried. Every Studio press is unverified: Lamp off and on, the speed popup's clicks, the temperature fields' typing and Enter, and the fan popup's names, percents and buttons.

## Open

- A hold time that turns a heater off after 15, 30 or 60 minutes. Not built. The owner decides whether a heater set from the phone should turn itself off.
- Whether temperature changes during a print should ever be allowed. The owner decides. Studio allows them.
- Whether Ludicrous should be offered at all on this printer. Not checked.
- Whether a chamber target of 40 °C or more should switch the air duct to heating mode, as Studio offers. The driver says no for now. The owner decides.
- Whether the X2D's speed percents are 50, 124 and 166 like other Bambu printers. Not seen on our printer.

## Sources

- Bambu Studio 02.09.02.62: `DeviceWeb/.../ControlPanelPage.tsx` (the web Device tab), `ViewModelActions.cpp` (the speed popup, fan popup, lamp warning and temperature commits), `Widgets/StepCtrl.cpp` (the speed bar's clicks), `Widgets/FanControl.cpp` (fan steps, the 154 point fan control and the print warning), `DeviceCore/DevDefs.h` (extruder 0 is the right nozzle, 1 the left), `DeviceCore/DevExtruderSystem.cpp` (`snow`), `resources/printers/N6.json` (the X2D's limits and fan names)
- spooled: apps/studio-driver/src/application/use-case/device-settings.ts, apps/api/src/domain/services/printer-command-effect.ts, apps/api/src/application/use-case/send-printer-command.ts, apps/web/src/features/now/components/printer-settings.tsx
- fab repository: docs/making/setup.md, "Connecting the printer" (the Lamp press and its warning)
