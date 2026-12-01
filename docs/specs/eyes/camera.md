# Camera in the app

The X2D has a camera in the chamber. Its picture reaches other devices through port 322 on the printer, and that port refuses every connection until LAN live view is switched on in the printer's settings. On our X2D it is off today, so the connection was refused when checked on 2026-12-01. Once it is on, a program needs the printer's access code to read the picture.

With this feature, the printer card in spooled shows what the chamber looks like. A tap on the card gives one still picture, taken a moment ago. A second tap starts live video for as long as the owner keeps watching. Example: the owner is at work, a hook coupon plate has been running for two hours, and one look at the phone shows whether the first layer is clean or the part is lifting at a corner.

Bambuddy treats the camera as its central feature and has fixed more than a dozen camera bugs. Most of them come from one fact in its source: Bambu firmware allows one camera connection at a time. A second program that opens the camera either gets refused or kicks the first one off. Bambuddy's comments name an X2D on firmware 01.01.00.00 as one such case. Whether firmware 01.03.00.00 behaves the same is not checked.

Today spooled has no camera. The roadmap lists "a camera still on the printer card" under Later. The printer card shows state, progress, time left and layer only.

**Status.** proposed, not built · **Owns.** how spooled gets and shows the camera picture, and who may hold the camera connection · **Needs.** the printer connection and LAN live view · **Size.** large for live video, small for the still

## Decision

Proposal: build the still first, then live video, as two steps with one shared camera connection behind both.

1. The still. The server opens the camera when a viewer asks, takes one picture, closes the camera, and hands the picture to the phone. Nothing is recorded. The card shows the picture with the time it was taken.
2. Live video. The server keeps one connection to the camera while at least one viewer watches, passes the same pictures to every viewer, and closes the connection a few seconds after the last viewer leaves. Bambuddy waits 5 seconds. That number is Bambuddy's, not measured on our X2D.

Everything else that wants a picture from the camera asks the same server code for it: [the timelapse](timelapse.md), [alerts with a photo](phone-alerts.md), [failure spotting](failure-spotting.md) and [print photos](../records/print-photos.md). None of them opens the camera on its own. A request that arrives while another is running joins it and receives the same picture. This is Bambuddy's answer to a bug where a snapshot and a detection poll knocked the live stream over.

The camera never switches the chamber light by itself. A dark chamber gives a black picture, and the card says "the chamber light is off" with a button that opens the light control from [speed, light, temperatures and fans](../control/speed-light-temperatures-fans.md). Bambuddy can switch the light on for the camera and off again 15 seconds later. That would be a printer command nobody asked for, so spooled leaves it out unless the owner turns it on.

## Behaviour

1. The owner opens the printer card. Next to the state there is a camera button, shown only when spooled knows the camera is reachable.
2. A tap fetches one still. The card shows "taking a picture" and then the picture with its age. Tapping the picture again gets a fresh still.
3. A "Watch live" button under the still starts the video. The picture updates several times a second. The button turns into "Stop".
4. The owner closes the card, locks the phone or switches app. The video stops within a few seconds on the phone side, and the server closes the camera a few seconds later.
5. The access code never reaches the phone. The phone talks to spooled only, with the key it already has. Pictures cannot carry that key in an image link, so a picture or video is fetched with a short-lived link that opens that one stream and nothing else. Bambuddy's links last 60 minutes. The length for spooled is open.

## Edge cases

| Situation | What happens |
|---|---|
| LAN live view is off on the printer | The card says "camera is off on the printer" and names the setting. Nothing is retried every few seconds. The check runs again when the owner taps |
| The printer is offline | No camera button. The last still stays on screen, marked with its age and greyed out |
| Two phones ask at once | One camera connection serves both. Each gets pictures |
| Bambu Studio or the Bambu phone app is showing the camera | The printer may refuse spooled or drop the other viewer. Not checked on our X2D. spooled shows "the camera is busy" and tries again once after 10 seconds, then waits for a tap |
| An assistant asks for a still while the owner watches live | The assistant gets the picture the live stream already holds, not a new connection |
| The video freezes and repeats one picture | A stream that sends byte-identical pictures for 20 seconds is closed and opened again. The 20 seconds is Bambuddy's. A truly still, dark chamber can look frozen, so after one restart the check waits much longer before the next one |
| The chamber is dark | The picture is black. The card says the light is off, and does not call the camera broken |
| A still is taken while the print is ending | The picture can show the head still moving or the bed already lowered. Bambuddy's finish photos had both faults. Stills show their age, and the finish photo has its own timing in [alerts](phone-alerts.md) |
| The server restarts during live video | The stream stops. The phone shows "connection lost" and offers "Watch live" again. No automatic reconnect loop |
| The owner taps "Watch live" five times | One stream. Extra taps join it |
| The owner is away from home | Video is heavy on mobile data. The still is the default, and live video asks first. Reaching spooled from outside is in [the phone app](../upkeep/phone-app.md) |
| The picture needs turning | Bambuddy has a rotation setting for cameras. Whether our X2D's picture is upright is not seen |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The printer refuses the connection | "The printer refused the camera. Is LAN live view on?" | Nothing. The last good still stays |
| The access code is wrong | "The printer did not accept the access code" | Nothing |
| The video program on the server is missing | "The server cannot decode the camera picture" | Nothing. Not checked whether the home server has one |
| A still takes longer than 15 seconds | "No picture came back" | Nothing. Bambuddy's limit is 15 seconds for a test and 20 for detection |
| The connection drops during live video | The video freezes with a "lost" badge | The last frame, marked old |

## Alternatives

- **Link to Bambu Studio or the Bambu phone app for the camera.** No work, but the owner leaves spooled, and those programs can hold the single camera connection.
- **A separate camera on the shelf.** Not one connection to share, but another device to buy and mount. Bambuddy supports such cameras, and nobody here has asked for one.
- **Live video only.** One code path, but a still is what the owner wants most of the time, and video costs data and printer time.

## Consequences

- The printer card becomes the place to look at a running print.
- The server needs a way to read the camera's video format. Bambuddy hands it to a video program and found that some builds of that program cannot talk to the printer's security layer, so it put a small relay between the two. Whether spooled needs the same is not checked.
- Every other eyes feature depends on this one connection being shared well.

## Not in this feature

- Saving pictures with a print: [print photos](../records/print-photos.md).
- A video of the whole print: [timelapse](timelapse.md).
- Automatic checks of the picture: [failure spotting](failure-spotting.md).
- Switching the chamber light: [speed, light, temperatures and fans](../control/speed-light-temperatures-fans.md).

## How we know it works

- With LAN live view off, the card says so and the server makes no repeated attempts.
- Two phones and an assistant ask for a picture within one second, and the printer sees one connection.
- Closing the card stops the camera within a few seconds, and Bambu Studio can then open its own view.
- A restart of the server during live video leaves no stuck connection.
- On the real X2D: turn LAN live view on, take a still with the chamber light on and off, run live video for ten minutes during a print, and open the camera in Studio at the same time to see which side loses.

## Open

- What happens on firmware 01.03.00.00 when two programs open the camera? The owner can test it once LAN live view is on.
- Is LAN live view acceptable to turn on? It changes a printer setting and may lower what Studio can do with the camera. The owner decides.
- How long should a picture link last? The owner decides.
- Is the picture upright, and does the camera see the whole plate?

## Sources

- Bambuddy: backend/app/services/camera.py, camera_fanout.py, camera_light.py, camera_profiles.py, backend/app/api/routes/camera.py, CHANGELOG entries for #1089, #1271, #1348, #2705, #2707, #3218
- spooled: docs/roadmap.md, docs/frontend.md, apps/api/src/domain/models/live-printer-status.ts, apps/api/src/infrastructure/printer/bambu-feed.ts
- Printer: docs/making/research/2026-12-01-bambuddy.md in the fab repository
