# Humidity and drying

The AMS 2 Pro measures the humidity inside it and can dry the spools it holds by heating. A damp PETG or nylon spool prints stringy and weak, so the owner wants to know when a spool has sat in a wet AMS, and when it was last dried.

With this feature, spooled does five things. It shows each AMS's humidity. It shows whether the AMS is drying, with the time left. It starts and stops a drying cycle from the phone. It records the date each spool was last dried. It holds a humidity limit per filament, and marks a slot whose AMS has been wetter than that for a while. Example: the owner opens the shelf, sees slot 3's nylon marked "AMS at 41 percent, limit 20", taps Dry, confirms 70 degrees for 8 hours, and a week later the spool's card still says "dried 2 December".

**The Studio route.** Read and Remember send nothing: the numbers come from the printer's reports. Control goes through Bambu Studio by way of the Studio driver ([commands through Bambu Studio](../control/through-studio.md)). Studio's Device tab has a "Humidity" button on each AMS, in the recorded tree `apps/studio-driver/fixtures/device-printing.tree.md`. Studio's drying controls for the AMS 2 Pro sit behind it, but no recorded tree holds the popup it opens, so whether Studio there offers Start, Stop, a temperature and hours is an open question below. Developer Mode stays off.

Today spooled reads none of this. The printer's reports carry the numbers, and spooled drops them. The shelf holds no drying or humidity fact for a spool or filament.

**Status.** Read and Remember are built in part: the printer card on the Now page shows each AMS's humidity and drying state with the time left, the spool carries the date it was last dried when a cycle is seen to end, and one humidity limit for all filaments drives an alert that is off by default. Not built: the limit per filament, the mark on a slot, the stamp's temperature and hours, stamping by hand, and all of Control. Control stays proposed until the Studio drying popup is recorded. See [Drying and the last-dried date](../../data-model-phase-2.md#drying-and-the-last-dried-date) · **Owns.** humidity readings, drying status and control, the last-dried date, and the humidity limit and drying settings per filament · **Needs.** the printer connection to read, the Studio driver on the owner's Mac to start and stop · **Size.** large

## Decision

Proposal, in three steps that can ship one at a time:

1. **Read.** Show humidity and drying status. Needs only the connection.
2. **Remember.** Record last-dried per spool from every cycle seen, and by hand. Add a humidity limit per filament.
3. **Control.** Start and stop drying, with a confirmation that names the temperature and hours.

Control heats the AMS, so it happens only on the owner's tap. spooled never starts drying by itself. Bambuddy's automatic drying (start when humidity is high, or before a queued print) is not proposed. Its changelog lists many faults from it: cycles restarted every few seconds (issue 2801), twelve-hour cycles started by a lid opening (issue 2518), and a loop of abandoned cycles (issue 2770).

Humidity is the percentage the printer reports. The printer also sends a one-to-five index that runs the other way, where a high number means dry. spooled never converts the index. A unit that sends only the index shows "no reading" (Bambuddy's issue 3140).

Drying temperature and hours per filament come from the filament's maker, kept on the filament with its source as limits are. A filament with none cannot be dried from the app, and the confirmation says so. Bambuddy fills a missing value with PLA's. Nobody has approved a number for any filament here.

## Behaviour

1. The shelf shows, per AMS, the humidity with its age ("38 percent, 2 minutes ago") and the drying state. States: checking, drying with time left, cooling, stopping, error, heater out of control, off.
2. A slot whose AMS has stayed above the filament's limit for fifteen minutes gets a mark. Fifteen minutes is Bambuddy's lid-opening guard, not measured here.
3. Tapping Dry on an AMS opens the confirmation: filament, temperature, hours, "This heats the AMS. Do not leave anything inside that is not filament." The temperature and hours come from the filament, and the owner can lower them, never raise them above its limit.
4. Tapping Dry sends the command. The state shows "Checking", then "Drying", from the printer's reports.
5. Stop asks one question, then sends. The phone says "Stop command sent" until the report shows stopping or off.
6. When a cycle ends, spooled stamps each spool in that AMS's slots with the date, temperature and hours.

## Edge cases

| Situation | What happens |
|---|---|
| A print is running | Dry is off. Bambuddy's table lists the X2D as able to dry during a print from an early firmware version. Not seen on ours |
| The printer refuses for a reason | The printer names it, such as busy, not enough power, filament at the outlet, already drying, or "plug in the external power adapter". spooled shows the reason in words and keeps nothing |
| The AMS accepts the command and never heats | The countdown stays put and no phase shows for 150 seconds. The card says "Drying not running" (Bambuddy's issue 2896). No stamp is made |
| The firmware ends the cycle early because the filament is dry | A cycle that ran at least half of its length, or to within five minutes of its end, is stamped. A shorter one is not, and the owner can stamp by hand |
| The owner stopped the cycle | Stamped only by the same rule |
| The cycle was started on the printer's screen | spooled sees the countdown. The printer never reports the filament or the temperature. The stamp has the date and "temperature not known" |
| spooled restarts during a cycle | The running cycle is stored when started from the app, so the stamp stays complete. A cycle started elsewhere is stamped only if it is seen to run to its end |
| The connection drops through the end of a cycle | The end is not seen. The slot shows "not known". No stamp. The owner can stamp by hand |
| A spool is moved to another slot during the cycle | The stamp goes to the spool that sits in a slot at the end |
| A slot is empty or its spool is unknown | Nothing to stamp for that slot |
| The AMS holds spools of different materials | The confirmation lists them and picks the lowest limit among them. The owner may choose another filament |
| Humidity reads high right after a cycle | The AMS reads wetter while warm. The mark waits until the unit has cooled |
| The humidity reads high because the lid was open | The fifteen-minute wait covers it |
| Two phones tap Dry together | The first command is sent, the second finds a cycle starting and does nothing |
| An assistant asks to start drying | It must state the owner's approval for this temperature and time, or the tool refuses |
| The owner taps Dry, then the AMS state says error | The red state shows, with the instruction "Look at the printer." No stop is sent by itself |
| A spool is dried in an oven or a dry box | The owner records a last-dried date by hand on the spool |
| The humidity limit is missing for a filament | No mark, and the filament row says "no limit set" |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| Printer control not set up, Studio not running, or the drying control not found | "Printer control is not set up", or the driver's reason | Read features keep working |
| The command is refused | The printer's reason | Nothing |
| No report follows the command | "Not confirmed" | The old state |
| The filament has no drying settings | "Set this filament's drying temperature and hours first" | Nothing is sent |

## Alternatives

- **Automatic drying.** Rejected above. It heats without the owner.
- **Record humidity history.** Useful for a chart, not needed to decide. Left open.
- **Convert the index to a percentage.** Wrong, because the index runs the other way.

## Consequences

- A filament gains a humidity limit and drying settings, each with a source.
- A spool gains a last-dried record: date, temperature, hours.
- spooled starts to send commands that heat. The confirmation is the safety.

## Not in this feature

- Phone alerts for wet filament: [phone alerts](../eyes/phone-alerts.md).
- Printer-wide commands: [printer commands](../control/printer-commands.md).
- Loading and unloading: [load and unload](load-unload.md).

## How we know it works

- A unit reporting only the index shows "no reading".
- A cycle with a replayed countdown stamps its spools once.
- A restart mid-cycle keeps the stamp complete.
- A filament without settings cannot be dried from the app.
- On the real X2D: read humidity first. Then start a short, low cycle on an AMS holding PLA only, watch the states, and stop it.

## Open

- Does Studio's Humidity popup on the Device tab start and stop drying, and does it take a temperature and hours? Nobody has opened it on the real Studio. If it has no such control, Control is not built and the owner decides what replaces it.
- Do the X2D's reports carry the percentage? Not seen on our X2D.
- Which temperature and hours does each maker give for the owner's filaments, and which limit? The owner decides once a source is read.
- Is a humidity history worth storing? The owner decides.

## Sources

- Bambuddy: backend/app/utils/ams_humidity.py, backend/app/utils/ams_drying.py, backend/app/services/spool_drying.py, backend/app/services/drying_preflight.py, backend/app/services/printer_manager.py, backend/app/services/bambu_mqtt.py, CHANGELOG entries for issues 2518, 2759, 2770, 2801, 2863, 2896 and 3140
- spooled: docs/data-model.md (filament limits), docs/data-model-phase-2.md part G, apps/api/src/infrastructure/printer/tray-report.ts
