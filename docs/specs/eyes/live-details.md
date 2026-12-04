# Live details of a print

The printer card shows state, progress, time left and layer. A print has more going on than that. At the start the printer spends minutes levelling the bed and heating the nozzle while progress sits at zero. During a print the nozzle, bed and chamber temperatures say whether the heaters keep up. The door and the fans say why a print paused or why the chamber is too warm for PLA.

With this feature, the printer card gains three things. A stage name says what the printer is doing now, such as "Heating nozzle" or "Inspecting first layer". A temperature chart shows the nozzle, bed and chamber over the last hours. A row of small facts shows the door and each fan. Example: the owner sees "Heating chamber, 31 of 60 degrees" at 0 percent and knows the print has not started, instead of wondering why nothing moves.

Bambuddy has a table of 69 stage names copied from Bambu Studio's source. Bambuddy records the heater temperatures once a minute into a database and keeps them 30 days. It reads the door from one bit of a status number, and the fans from a list the printer sends. spooled today shows none of it. Its reading of the printer says "nothing of it is stored" and carries no stage, no temperature, no door and no fan.

**Status.** built (task 3); split into the print card and the Printer tab on 2026-12-04 · **Owns.** which live facts the print card and the Printer tab show, which of them are kept, and which screen holds each control · **Needs.** the printer connection. Showing needs nothing more, and no command is sent · **Size.** medium

## Two screens

The owner decided on 2026-12-04 that the Now page's card shows the print and nothing else. Slot and device controls squeezed into it mixed "what is printing now" with "what is in the machine", and the card grew too long. The owner reads spooled mostly on a desktop PC, so the Printer tab is laid out for a wide screen first and still works on a phone.

**The print card**, on Now, shows the state, the plate, the stage, progress, time left, layer and start time, and Pause, Resume, Stop and Skip objects. It keeps the camera, the plate clearance, the faults, the readiness warning, and the Filament may run out lines of the plate that prints, because those belong to the print. A link under it opens the Printer tab.

**The Printer tab** (`/printer`) is drawn like Bambu Studio's Device tab. The AMS comes first. On a desktop, A1 to A4 and Ext stand in one row of five equal tiles, as in Studio, and Ext 2 joins the row once the printer reports the second holder. On a phone the tiles go two by two, with Ext below. Each tile shows the spool's name, a colour swatch, grams left (red under 150 g), the nozzle the slot is loaded on, and the slot's printer state from [slot write-back](../spools/slot-write-back.md): a tick and "On printer" when the report matches the spool, "Setting…" while a write runs, "Not set" after a failed write, or what the printer shows instead. An empty slot says Empty. A failed write also stands under the AMS with its fix, and Retry when retrying is safe. Each AMS unit's humidity and drying state follow.

A tile darkens under the pointer, and a click opens a panel at the right edge of a desktop, with the tile marked; on a phone it opens a sheet from the bottom of the screen. Escape, Close or a click outside closes it. The panel holds the slot's state, Unload A2 when the printer reports the slot loaded on a nozzle ([load and unload](../spools/load-unload.md)), and Change spool, which lists every spool with filament left and the slot each sits in. A slot that is not loaded shows "Not loaded" and no button. Unload heats the nozzle, so it asks once, and it is off while a print runs. Picking a spool records it and sets the slot on the printer by itself.

Under the AMS the Device panel has two columns on a desktop. The left one has one compact row per heater, left nozzle, right nozzle, bed and chamber: its temperature, its target or "off", and outside a print a field, Heat, and Off while it heats. The right one has the speed buttons during a print and the fans as plain percent readings ([speed and temperatures](../control/speed-and-temperatures.md)). The door and the temperature chart follow. At 1440 by 900 the speed buttons stand in view without scrolling. On a phone the columns stack and every control is 48 pixels tall, for a thumb.

Every slot on screen goes by the name the printer's screen and Studio use, A2 or Ext, never spooled's own ams1-2 or external. The Filament may run out lines on the print card and the queue say "A2, PLA matte white: 96 g left, 140 g needed".

## Decision

Proposal, in the order of what helps most for the least work:

1. **Stage name beside the progress.** Show the stage's words from the printer's report. This is the cheapest and answers the question "is it stuck?". A stage the table does not know shows "Working (stage 74)", not an invented word, and spooled logs the number so the table can grow. Bambuddy's table has gaps too, and it marks stage 74 as "seen on an H2D".
2. **Temperatures now.** Left nozzle, right nozzle, bed and chamber, each with its target. Shown while a print runs or a heater is on.
3. **Door and fans.** One line: door closed or open, part cooling fan, left and right auxiliary fans, exhaust fan, each in percent. Bambuddy's source says on the X2D auxiliary part 2 is the left fan, part 10 the right one and part 3 the exhaust fan, and that the exhaust fan is listed only when the exhaust kit is fitted. Seen on our X2D: the exhaust fan is listed and fitted.
4. **Temperature history.** One sample per minute for each heater, with its target, while the printer is connected and something is heating or printing. Kept for 30 days, Bambuddy's period, as a number the owner can change. A chart for the print is on its page, and a chart for the last 24 hours is on the printer card.

All four only read. spooled never sets a fan, by the owner's choice on 2026-12-04. Setting a temperature is in [speed and temperatures](../control/speed-and-temperatures.md), and it is a command that goes through Bambu Studio by way of the Studio driver and asks for a confirmation.

## Behaviour

1. The card shows the stage as a line under the progress bar: "Heating nozzle" or "Printing". During the first minutes the card shows the stage name in place of "0 percent".
2. A tap on the card opens the details: four temperatures, the door, the fans.
3. A chart button opens the history. Hours back are chosen from 1, 6, 24 and 168. Each heater has a line and a thin line for its target. A pause or an error stage is marked on the time axis.
4. Everything shows how old it is. A value more than 30 seconds old shows its age. After the connection is lost, the details stay on screen greyed out with "last report at 14:02", never as if live.

## Edge cases

| Situation | What happens |
|---|---|
| The printer sends only changes | A value that is not in a report keeps its earlier value. A value that was never reported is shown as unknown, not as zero |
| The first report after spooled starts | The details are unknown until the full report arrives. spooled asks for it on connecting, as it does now |
| The connection is lost | The details grey out with the time of the last report. The chart shows a gap, not a straight line across it |
| The server restarts during a print | Stored samples stay. A gap shows for the minutes lost |
| A temperature is outside what a nozzle can reach | Bambuddy ignores a nozzle reading below minus 50 or above 500 degrees as garbage. spooled does the same and keeps the old value |
| Which nozzle a number belongs to | On two-nozzle printers Bambuddy found one field that mirrors the left nozzle, and reads both from a separate list. On our X2D the two readings are not yet seen. The first use must be compared with the printer's own screen. To avoid heating anything for the test, compare during a real print |
| The parked nozzle | The nozzle not in use is cooler. That is normal, and the card does not warn |
| The chamber's reading | The chamber's number can be encoded in a way that tells whether its heater is on, on an H2D. Not seen on our X2D. The chamber limit is 65 degrees, from the printer's page |
| The door sensor | Bambuddy's source lists the X2D among models with a door sensor. A model with no sensor kept showing "Door closed" forever, so the card shows the door only if the printer has reported it at least once. Not seen on our X2D |
| A stage that does not fit the state | The printer is idle and the last stage shows leftover. The stage line is hidden when the state is idle or finished |
| A leftover layer from the last print | After a print starts, one report can carry the old print's final layer. Bambuddy saw 357 of 357 on an H2S. spooled ignores a layer until the new print reports one below the old total |
| A pause stage | "Paused: door open", "Paused: filament ran out" and the like are shown in words. The cause also goes to [printer errors](../control/printer-errors.md) |
| Fan speeds have different scales on different firmware | Bambuddy converts them. Our values need checking against the printer's screen |
| A print from Studio | Same details. They come from the report, not from the file |
| Two phones | Each reads the same server state. There is no per-phone setting |
| The owner opens the chart for 168 hours | About 10,000 points per heater. The server reduces them to a few hundred before sending |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| A sample cannot be stored | Nothing. It is logged | The next sample is tried a minute later |
| The history table grows | Nothing | Old rows are deleted daily. Bambuddy found that a retention of zero or less deleted everything, so the minimum is one day |
| A report cannot be read | Nothing | Everything shown stays as it was |

## Alternatives

- **Show only the stage.** Smallest. The owner has no way to see a heater that fails to keep up.
- **Keep no history.** No storage, but a chart of a ruined print is what shows the nozzle dropped 30 degrees in the middle.
- **Sample every few seconds.** Bambuddy found a minute enough for heaters. Finer data costs rows and adds nothing a phone can show.
- **Store only during prints.** Smaller still, and misses the preheat and cooldown, which are the interesting parts.

## Consequences

- The print card stays short, and the Printer tab holds everything about the machine.
- The printer card gets denser. On a phone, the stage and one line of temperatures show, and the rest sits behind a tap.
- spooled stores something new from the printer. It stores only numbers, and a few thousand rows a day.
- The stage table has to be looked after when firmware adds stages.

## Not in this feature

- Changing a temperature: [speed and temperatures](../control/speed-and-temperatures.md). Fans are never set.
- The error codes in words: [printer errors](../control/printer-errors.md).
- Humidity and drying of the AMS: [humidity and drying](../spools/humidity-and-drying.md).
- Alerts for any of these: [phone alerts](phone-alerts.md).

## How we know it works

- A fake report with a stage the table lacks shows "Working (stage n)".
- A report without a temperature leaves the old value, and a connection loss greys it out.
- A chart across a restart shows a gap.
- On the real X2D: watch a print from the cold start and compare stage, four temperatures, the door and the fans with the printer's screen at five moments. Open the door during a print.

## As built

- The reading of the printer carries the stage, nozzle, bed and chamber temperatures with their targets, the door and four fans (part cooling, left and right auxiliary, exhaust). The stage table has Bambu Studio's numbers 0 to 35. A number outside it reads "Working (stage n)", and 255 and -1 give no stage. The stage hides when the printer is idle or finished. A nozzle reading outside -50 to 500 is ignored. The door is bit 23 of `home_flag`, read with a bit operation because the X2D sends it negative. The chamber is `device.ctc.info.temp`, and the four fans (part cooling, left and right auxiliary, exhaust) are the percent in `device.airduct.parts`. All of this is checked against a real X2D capture, see [what the real X2D sends](../../data-model-phase-2.md#what-the-real-x2d-sends).
- After a connection loss the card keeps the last values greyed out and says "Not live. Last report at HH:mm".
- `printer_sample` holds one row a minute while the printer is connected and printing, paused or has a heater target above 0. It is pruned hourly to 30 days. `GET /api/printer/history?hours=` (1 to 168, default 24) answers with at most 300 averaged points, and a gap stays a gap.
- The Printer tab's Device panel opens "Door and temperature chart" with 1, 6, 24 and 168 hour buttons. The chart is hand-drawn SVG. The fans stand as their own lines above the heater controls.
- The print card shows the stage under the plate, unless the stage repeats the state.
- Not built: pause or error stages marked on the time axis.

## Open

- Which stages does our X2D send while it heats and levels, and what are their numbers? Seen so far: 0 while printing and -1 after the finish.
- Does the top-level nozzle temperature follow the active nozzle when a print uses the other one? Seen only on extruder 1.
- History is kept 30 days, fixed in code. The owner confirms or asks for a setting.

## Sources

- Bambuddy: backend/app/services/bambu_mqtt.py (stage table, temperature, fan and door parsing), backend/app/api/routes/printer_sensor_history.py, backend/app/main.py (the history recorder), CHANGELOG entries for #1866, #3373, #3521, the history retention fix and the leftover layer fix
- spooled: apps/web/src/features/printer/components/ams-panel.tsx, apps/web/src/features/printer/components/device-panel.tsx, apps/web/src/features/now/components/printer-card.tsx, apps/api/src/domain/models/live-printer-status.ts, apps/api/src/domain/models/printer-report.ts, apps/api/src/infrastructure/printer/report.ts, docs/frontend.md
- Printer facts: docs/making/research/2026-12-01-bambuddy-port-list.md in the fab repository
