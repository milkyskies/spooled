# Speed, light, temperatures and fans

The printer's screen lets the owner switch the chamber light, choose a speed mode, set the heaters and turn the fans up or down. Away from the printer, the same four things are what the owner wants most often: the light on before looking at the camera, a slower mode when a tall part wobbles, the nozzle warmed before the owner walks over to change a spool.

An example from the shop. The owner is at work, a PETG print is at layer 90, and the owner wants to see it. The owner taps the light. The camera view lights up ([camera](../eyes/camera.md)). Later, a thin tower looks shaky, so the owner picks Silent. The printer's estimate gets longer and the finish time on the card moves with it.

spooled shows none of these settings today, and sends no command. Every command here goes through [sending commands to the printer](printer-commands.md).

**Through Bambu Studio.** The owner chose to send the chamber light through Bambu Studio instead of Developer Mode. [Commands through Bambu Studio](through-studio.md) owns how the light commands are sent, judged and shown, and replaces the Developer Mode route below for the light.

**Status.** proposed, not built · **Owns.** which settings the owner can change from the phone, their limits, confirmations and the hold timer on a heater · **Needs.** the printer connection, Developer Mode · **Size.** medium

## Decision

Proposal: four small controls on the printer card, each one command.

1. **Light.** A switch for the chamber light. One tap, no confirmation.
2. **Speed.** Four buttons: Silent, Standard, Sport and Ludicrous. These are Bambuddy's four modes, and Bambuddy reads the current one from the status report. Only while a print is running or paused. Silent and Standard send at once. Sport and Ludicrous ask first.
3. **Fans.** The part cooling fan, the left and right auxiliary fans and the chamber exhaust fan, shown only for fans the printer reports. Steps of 0, 25, 50, 75 and 100 percent. One tap, no confirmation, because a fan cannot hurt the printer or the owner.
4. **Temperatures.** The nozzles, the bed and the chamber. Only while the printer is idle, finished or failed, never during a print. Always with a confirmation, and always with a hold time.

Proposal: spooled sends only these fixed commands. It never sends free-form printer instructions. Bambuddy sets temperatures and fans by sending raw printer instructions, which would let any caller send anything. spooled's caller can choose a number inside the limits below and nothing more.

## Behaviour

**Light.** The card shows the light's state from the status report. A tap sends on or off, and the switch settles when the report agrees. The X2D's number of chamber lights is not checked on our X2D. Bambuddy sends to two light names because the H2D has two.

**Speed.** The confirmation for Sport and Ludicrous names the filament on each nozzle and its flow limit when spooled knows one: "Sport raises the flow. The PETG in the left nozzle has a flow limit in its record, and this speed may pass it." Flow limits come from the filament's record. How each mode changes the flow is not measured, so the sentence states the limit and does not compute the result. After a change, the finish time on the card is wrong until the printer reports a new remaining time. Bambuddy treats a time worked out from the slicer's figures as valid only in Standard mode, because the printer rescales its own estimate by a factor Bambuddy has not measured. spooled follows this and shows "estimate changes with speed" in the other modes ([queue times](queue-times.md)).

**Fans.** Each fan shows its percentage as the printer reports it. The printer reports fan speed in sixteen levels, so 50 percent can come back as 47 or 53, and spooled accepts a difference of one level as "Took effect". The print's own instructions set the fans again at the next layer or filament change, so a hand setting may be overwritten while the print runs. How soon this happens on the X2D is not seen. The card says "set at 14:02" so the owner can read a reverted value correctly. On the X2D, Bambuddy reads the left auxiliary fan as part 2, the right one as part 10 and the exhaust as part 3, and shows an exhaust fan only when the printer lists it.

**Temperatures.** One sheet. The owner picks the part to heat (left nozzle, right nozzle, bed or chamber), types a target or taps a preset, and picks a hold of 15, 30 or 60 minutes. The sheet checks the target against three limits, in this order:

1. The printer's own: 300 °C for a nozzle, 120 °C for the bed and 65 °C for the chamber, from the fab repository's printer notes on the X2D. The sheet refuses a larger number. The Bambuddy source accepts a little more, which the printer then clamps.
2. The filament's safe range, when the spool in that nozzle is known. A target above the range's maximum needs a second confirmation: "PLA in this nozzle has a safe maximum below this target. Heating this high can burn it." The sheet names the real maximum and the target.
3. The target means "heat and hold". The sheet says so: "The left nozzle heats to 220 °C and stays hot until 14:30."

After the confirmation, the card shows each heater with its current and target value and a "hold until" time. When the hold time ends and the printer is still idle, spooled sends target zero. The owner chose the time in the sheet, so this is not a command spooled makes up. Turning a heater off is also a button on the card, with no confirmation.

## Edge cases

| Situation | What happens |
|---|---|
| A temperature is asked for while a print runs | Refused: "Change the temperature in the slicer, or stop the print". A change in the middle of a print alters the part and the filament's settings. Whether the owner may want it later is open |
| The hold ends while the server is down | On the next start spooled finds the hold overdue and sends zero at once. The card says "turned off late" |
| The hold ends and a print has started in the meantime | Nothing is sent. The print owns the heaters |
| The server restarts during a hold | The hold is kept in the database and continues |
| The owner starts a print while a hold is running | The hold is dropped. The print's own heating takes over |
| Two phones set different targets | The later one wins, like the printer's own screen. The log shows both, and the second says "replaced the target set by phone one" |
| The left nozzle's target is not reported | The X2D's report of nozzle targets is not checked. Bambuddy's H2D reports no left-nozzle target, and Bambuddy remembers it itself. spooled judges the heater by its current temperature rising and shows "target not reported" |
| Both nozzles are asked to heat | Two commands. They are different kinds in the commands spec, and they go together |
| The chamber is set above what the printer allows | Refused by the sheet before sending. The chamber only reaches 65 °C on the X2D |
| The light is changed on the printer's screen | The card follows the report. No log row with a sender, and a "state changed at the printer" row |
| A fan is asked for that the printer does not list | The control is not shown. A direct call is refused |
| The print ends while a speed button is waiting | The command is not sent, or is sent and ignored. The card reads "Not needed, the print ended" |
| The speed is set and the print finishes | The speed mode returns to the printer's usual one at the next print. Whether the printer remembers the mode is not seen on our X2D, so the card shows the current mode at each print's start |
| A dual-nozzle print is running and the owner asks for a fan | The fan acts on the whole print. Which nozzle is cooled is the printer's decision |
| An assistant asks to heat or change speed | Refused. Only the light is open to assistants, and only when the owner switched assistant commands on |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Developer Mode off | "Developer Mode is off on the printer" and every control is greyed | A log row |
| The printer refuses | The printer's reason, or "The printer refused" | A log row |
| No effect seen | "The printer shows 50 percent, not 100. The print may have set the fan again" for a fan, or "The nozzle is not warming" for a heater | A log row |
| A target is outside a limit | The limit in words, nothing sent | A log row, "Not sent" |
| The hold's off command fails | The card says "Could not turn off. Check the printer" and stays loud until the heater reads cold | The hold, with its failure |

## Alternatives

- **Free G-code box.** The most flexible. One mistyped line can move the head into the bed, so no.
- **Allow temperature changes during a print.** Handy for a clog. Open for the owner.
- **No hold time.** Simpler, and a heater left on by mistake stays on all night.
- **A hold that spooled turns off by itself even during a print.** Dangerous. The print owns the heaters.
- **A slider for fans.** More exact, harder to hit on a phone, and the printer reports sixteen levels anyway.

## Consequences

- The card gains a light switch, four speed buttons, fan steps and a heater sheet.
- A heater with a hold is a command spooled sends later, so the server's clock and its restarts matter.
- The finish time on the card becomes less certain whenever the owner picks a speed other than Standard.

## Not in this feature

- Preheating before a print starts: [starting a print](start-print.md).
- Switching the air duct between cooling and heating, and drying the filament in the AMS: [humidity and drying](../spools/humidity-and-drying.md).
- Which speed a design should print at. That belongs to the slicer settings in the fab repository.

## How we know it works

- A fan step shows within one level of the chosen value.
- A heater with a 15 minute hold turns off at 15 minutes, also after a server restart.
- A heating request during a print is refused.
- A target above the printer's limit never leaves spooled.
- On the real X2D with Developer Mode on: how many lights it has, whether the left nozzle's target is reported, how soon a print overwrites a fan setting, and which speed modes the printer accepts. None of this has been seen.

## Open

- Whether temperature changes during a print should ever be allowed. The owner decides.
- The holds of 15, 30 and 60 minutes. The owner decides.
- Whether Ludicrous should be offered at all on this printer. Not checked.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (speed, light, fans, temperatures), backend/app/api/routes/printers.py (limits on each setting), backend/app/utils/printer_models.py (X2D fans and chamber limit), CHANGELOG.md (issue 2691)
- spooled: docs/data-model.md (filament limits), apps/api/src/domain/models/live-printer-status.ts, docs/frontend.md (Now screen)
- fab repository: docs/making/printer.md (the X2D's temperature limits)
