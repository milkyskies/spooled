# Spotting a failing print from a picture

Most failed prints show it long before they end. A part comes loose and the printer keeps laying plastic into the air, which makes a tangle called spaghetti. A first layer that does not stick shows as gaps or curled lines. The owner sleeps, works or is away, and a failing print costs hours of the printer, grams of filament and sometimes a collision with the nozzle.

With this feature, spooled would look at the camera picture during a print and raise an alert when it looks wrong. Example: at 02:10 the hook coupon plate lets go of the bed, and the 02:15 alert says "Possible spaghetti, tap to look" with the picture.

The X2D already checks for some of this. The printer has a stage called "Inspecting first layer", and Bambuddy's source records that the printer's own AI monitor stops a print for spaghetti and reports it with an error code that Bambuddy files as "Spaghetti or detached". Whether the monitor is switched on in our printer is not checked. Bambuddy itself adds a second detector. It sends a snapshot every few seconds to either Obico, an open-source program that the user runs on a server of their own, or to OctoEverywhere, a company's cloud service. Today spooled has no picture of any kind and no such check.

**Status.** proposed, not built, and the proposal is to start with what the printer already does · **Owns.** which checks look at the picture, what they may do, and what leaves the home network · **Needs.** the printer connection, the [camera](camera.md) and [phone alerts](phone-alerts.md) · **Size.** large for a detector of our own, small for the printer's own stops

## Decision

Proposal in three steps, each independent. The owner may stop after any of them.

1. **Use the printer's own checks.** spooled already follows the printer's reports. When the printer stops a print by itself, the alert says why, in plain words, using [printer errors](../control/printer-errors.md), and the failure is recorded with [failure reasons](../records/failure-reasons.md). Nothing is sent anywhere. Check first whether the printer's AI monitor is on and which stops it makes. That check is for the owner, on the printer's screen and in Studio, and spooled changes no setting.
2. **A look on request.** A "Look at this print" button takes a picture and sends it to an assistant the owner picks, such as Claude, with the plate name, the layer and the question "does this look like a failing print?". The answer comes back as text on the page. Nothing runs by itself. Each use sends one picture outside the home, and the owner starts it.
3. **A check on a timer, optional.** During a print, every few minutes, spooled sends a picture to a detector the owner chose, and alerts on a suspicion. Off by default. See below for where the picture goes.

A check only alerts. It never pauses or stops a print. Pausing from a suspicion is a separate switch, off by default and described in [pause, resume and stop](../control/pause-resume-stop.md). A pause moves the head to park and can leave a blob on the model, and a false alarm would cost a good print. If the owner turns that switch on, the alert says clearly "Print paused because of a suspected failure", with Resume and Stop buttons that follow the rules of that spec.

## What leaves the home network

| Where the picture goes | What leaves home | Cost to the owner |
|---|---|---|
| Nowhere (step 1) | Nothing | None |
| A detector running on the home server (Obico's) | Nothing leaves. The server needs room for a machine-learning program. Not checked whether it fits | Server load, and a setup to look after |
| OctoEverywhere's cloud | A picture every 5 to 30 seconds, Bambuddy's range, for the whole print, to a company, with the owner's key | A free key today, per Bambuddy's changelog. Not checked beyond that |
| An assistant through spooled's tools (step 2) | One picture per request, to the assistant's provider | Whatever the assistant costs. Not checked |

What a picture shows matters too. The chamber camera sees the plate and the craft zone around it. If the owner does not want the room seen, a crop or a fixed mask is needed. That is open.

## Behaviour

1. The owner opens a print's page while it runs. Under the printer card there is a line "Checks: printer's own stops on".
2. In step 2, the button "Look at this print" shows "asking" and then the assistant's answer, with the picture beside it and the time it was taken.
3. In step 3, a switch "Check the picture during prints" shows where the picture goes and asks to confirm that.
4. A suspicion raises an alert with the picture, the layer, and the buttons "Open the print" and "Not a failure".
5. "Not a failure" is remembered for this print. The check stays quiet for the next 30 minutes of it. The 30 minutes is mine.

## Edge cases

| Situation | What happens |
|---|---|
| The camera is off, black or dark | The card says "cannot see", never "all clear". Bambuddy showed a green "Safe" for a detector that had never produced a verdict (#2952) |
| The detector cannot be reached | The same: "not checking". The alert list records that checks stopped |
| The picture is the same one repeated | A frozen stream looks calm. spooled treats a picture that does not change for 20 seconds as no picture. See [camera](camera.md) |
| The first minutes of a print | A warm-up period of 30 pictures is always safe. That is Obico's rule in Bambuddy's port |
| The plate's texture, labels or a wiper look like trouble | Bambuddy subtracts the printer's long-term average, kept across prints, so what the camera always sees counts as normal. It added this after a user's prints were paused again and again (#3459). Averages restart empty after a server restart |
| A print is paused and resumed | The check is not re-armed, so a resumed print is not paused twice. Bambuddy's rule |
| A clear or white filament on a white plate | The picture may show nothing. Not seen on our X2D |
| TPU or a support interface | A thin, stringy support can look like spaghetti. Not seen on our X2D |
| Two nozzles | The right nozzle works at the edge of the plate. Not checked whether its strings show |
| Two phones, or an assistant, respond to one alert | The first "Not a failure" stands. Later ones are recorded |
| The owner is looking at live video | The check reuses the live picture. It never opens a second camera connection |
| The server restarts during a print | The check starts again with a new warm-up. The print is unaffected |
| A print started from Studio | Checked like any other, using the printer's own plate and layer reports |
| The owner cancels at the printer | The check ends with the print |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The detector or assistant refuses or times out | "Not checking" on the card | Nothing is guessed. The next picture is tried at the next interval |
| The picture cannot be taken | "No picture" | The previous check's time |
| An alert cannot be sent | Marked "not delivered" in the alert list | The suspicion, in the print's record |

## Alternatives

- **Rely on the printer alone.** Free and private, and limited to what Bambu's monitor catches. This is step 1.
- **Obico at home.** Nothing leaves, but it is a program to run, and Bambuddy's scoring needed a long fix (#3459) before it stopped crying wolf.
- **A model in the cloud on every picture.** Fast to set up, expensive in bytes and privacy, and every false alarm wakes the owner.
- **Do nothing and look at the camera by hand.** The [camera](camera.md) already allows that.

## Consequences

- Step 1 costs almost nothing and might already catch the failures that matter.
- Steps 2 and 3 add outside parties to a shop that so far keeps everything at home.
- A detector produces false alarms. The owner has to feel that an alert is worth waking for, or will stop reading them.

## Not in this feature

- Pausing or stopping: [pause, resume and stop](../control/pause-resume-stop.md).
- Checking that the plate is empty before a print: [plate clear](../control/plate-clear.md).
- Saving the picture with the print: [print photos](../records/print-photos.md).

## How we know it works

- A recorded set of 100 pictures of good prints raises no alert.
- A recorded failing print raises an alert within a few checks.
- With the camera off, the card says "cannot see".
- A suspected failure never pauses the printer unless the owner turned that on.
- On the real X2D: let one print fail on purpose, such as a part with no bed adhesion, and see what the printer's monitor and the picture check each say.

## Open

- Is the printer's AI monitor on, and what does it stop? The owner checks on the printer.
- Does the owner want step 2 or 3 at all, and which party may see the pictures? The owner decides.
- Should a crop hide the room around the plate?
- How many false alerts a week would be too many?

## Sources

- Bambuddy: backend/app/services/obico_detection.py, obico_smoothing.py, octoeverywhere_detection.py, failure_detection_camera.py, notification_service.py, CHANGELOG entries for #2946, #2952, #3169, #3459
- spooled: apps/api/src/domain/services/print-tracker.ts, apps/api/src/infrastructure/printer/report.ts
