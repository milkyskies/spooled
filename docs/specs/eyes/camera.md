# Camera in the app

The X2D has a camera in the chamber. Its picture reaches other devices through port 322 on the printer, and that port refuses every connection until LAN Only Liveview is switched on. On our X2D the switch sits in the touchscreen's network settings under that name, and the owner turned it on on 2026-12-03. LAN Only Mode stays off. A program needs the printer's access code to read the picture.

With this feature, the printer card in spooled shows what the chamber looks like. The card offers live video only: "Watch live" starts the video for as long as the owner keeps watching. The owner decided on 2026-12-03 that the card needs no one-off still. Stills stay on the server for the assistants and for later checks such as [failure spotting](failure-spotting.md). Example: the owner is at work, a hook coupon plate has been running for two hours, and one look at the phone shows whether the first layer is clean or the part is lifting at a corner.

Bambuddy treats the camera as its central feature and has fixed more than a dozen camera bugs. Most of them come from one fact in its source: Bambu firmware allows one camera connection at a time. A second program that opens the camera either gets refused or kicks the first one off. On our X2D, firmware 01.03.00.00, the second program waits: with the camera open in Bambu Handy, a reader on the server connected and got the stream's description, then no picture for 45 seconds. A picture came at once after Handy closed its camera. Seen on 2026-12-03.

**Status.** built, waiting for the checks on our X2D · **Owns.** how spooled gets and shows the camera picture, and who may hold the camera connection · **Needs.** the printer connection and LAN Only Liveview · **Size.** large for live video, small for the still

## Decision

Build the still and live video together, with one shared camera connection behind both.

1. The still. The server opens the camera when a caller asks, takes one picture, and hands it back from `GET /camera/still`. Nothing is recorded. The printer card does not ask for stills; the assistants and later checks do.
2. Live video. The server keeps one connection to the camera while at least one viewer watches, passes the same pictures to every viewer, and closes the connection 5 seconds after the last viewer leaves. The 5 seconds is Bambuddy's number. A still keeps the connection for the same 5 seconds, so a second still or "Watch live" right after it reuses the connection.

Everything else that wants a picture from the camera asks the same server code for it: [the timelapse](timelapse.md), [alerts with a photo](phone-alerts.md), [failure spotting](failure-spotting.md) and [print photos](../records/print-photos.md). None of them opens the camera on its own. A request that arrives while the connection is open joins it and receives the newest picture. This is Bambuddy's answer to a bug where a snapshot and a detection poll knocked the live stream over.

The camera never switches the chamber light by itself. A dark chamber gives a black picture. Bambuddy can switch the light on for the camera and off again 15 seconds later. That would be a printer command nobody asked for. The owner switches the light from the printer card ([speed, light, temperatures and fans](../control/speed-temperatures-fans.md)).

The phone fetches the still and the video with the key it already holds, the same way it fetches a design picture. The picture never travels in a bare image link, so no link has to expire. The coordinator had picked 10 minutes for such a link on 2026-12-03, and the build made the link unneeded.

## The stream on our X2D

Measured on 2026-12-03.

- The address is port 322 on the printer, over RTSP with TLS, user "bblp" and the access code as password, path "streaming/live/1". The host and the access code are the ones the printer listener already uses.
- The video is H.264 at 1920 by 1080, served by LIVE555. The picture is upright. The camera sits low and wide-angle at the front and looks across the plate.
- ffmpeg reads it over TCP. One picture from it was a JPEG of about 80 kilobytes. Homebrew ffmpeg 7.1 rejects the option that switches off the certificate check, so spooled does not pass it, and ffmpeg then accepts the printer's own certificate.
- With the switch off, port 322 refuses the TCP connection.
- With another app holding the camera, the connection opens and no picture comes. So a connection that opens and sends no picture within 15 seconds means another app holds the camera.

The server turns the video into JPEG pictures, four a second at 1280 pixels wide, about 35 kilobytes each. That is about 1 megabit per second for each phone. The server image carries ffmpeg 7.1.5 from Debian.

## Behaviour

1. The owner opens the printer card. Under the state there is a "Watch live" button, shown while the printer is connected.
2. A tap starts the video. The picture updates four times a second and carries a "live" badge. The button turns into "Stop".
3. A tap on the live picture, or the Full screen button in its corner, opens the video full screen through the browser's Fullscreen API. The picture fills the screen on black without cropping, and the phone turns to landscape where the browser allows a lock. The back gesture, Esc or the exit button leaves full screen, and the video keeps playing on the card. Stop stays on the card.
4. After Stop, the last picture stays with its age, and "Watch live" comes back.
5. The owner closes the card, locks the phone or switches app. The phone stops the video at once, and the server closes the camera 5 seconds later.
6. The access code never reaches the phone. The phone talks to spooled only, with the key it already has.

## Edge cases

| Situation | What happens |
|---|---|
| LAN Only Liveview is off on the printer | The card says "The camera is off on the printer. Turn on LAN Only Liveview in the printer's network settings." Nothing is retried. The check runs again when the owner taps "Watch live" |
| The printer is offline | No "Watch live" button. The last picture stays on screen, marked with its age and greyed out |
| Two phones ask at once | One camera connection serves both. Each gets pictures |
| Bambu Studio or Bambu Handy is showing the camera | The printer holds spooled's connection open and sends nothing. After 15 seconds the card says "The camera is busy. Close the camera in Bambu Handy or Bambu Studio to watch it here." with a Try again button. Nothing retries by itself |
| An assistant asks for a still while the owner watches live | The assistant gets the picture the live stream already holds, not a new connection. No assistant tool asks for a still yet |
| The video freezes | A connection that sends no picture for 15 seconds is closed. Every phone watching it shows "The camera connection was lost." with Try again |
| The chamber is dark | The picture is black. The card does not call the camera broken. Saying that the light is off needs the light's state from the printer, which spooled does not read yet |
| A still is taken while the print is ending | The picture can show the head still moving or the bed already lowered. Bambuddy's finish photos had both faults. Stills show their age, and the finish photo has its own timing in [alerts](phone-alerts.md) |
| The server restarts during live video | The stream stops. The phone shows the lost connection and offers Try again. No automatic reconnect loop |
| The owner taps "Watch live" five times | One camera connection. Each tap replaces the phone's own video |
| The owner is away from home | Video is heavy on mobile data, and live video needs its own tap. Reaching spooled from outside is in [the phone app](../upkeep/phone-app.md) |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The printer refuses the connection | "The camera is off on the printer. Turn on LAN Only Liveview in the printer's network settings." | Nothing. The last good picture stays |
| The access code is wrong | "The printer did not accept the access code." | Nothing |
| ffmpeg is missing on the server | "The server cannot decode the camera picture." | Nothing |
| No picture within 15 seconds of connecting | The busy message, with Try again | Nothing |
| The connection drops during live video | "The camera connection was lost." with Try again. The last picture stays, greyed, with a "lost" badge | The last picture |
| The server has no printer settings | "The server has no printer to watch." | Nothing |

ffmpeg repeats the camera address, access code included, in its errors. The server cuts the code out before an error reaches a log or a phone.

## Alternatives

- **Link to Bambu Studio or the Bambu phone app for the camera.** No work, but the owner leaves spooled, and those programs can hold the single camera connection.
- **A separate camera on the shelf.** Not one connection to share, but another device to buy and mount. Bambuddy supports such cameras, and nobody here has asked for one.
- **A still button on the card.** Built first, then removed on 2026-12-03: the owner watches live and has no use for a one-off still on the card.
- **Short-lived picture links.** An image link cannot carry the phone's key, so Bambuddy hands out links that last 60 minutes. spooled's phone fetches with its key instead, which needs no link and no expiry.

## Consequences

- The printer card becomes the place to look at a running print.
- The server image carries ffmpeg. Bambuddy found that some ffmpeg builds cannot talk to the printer's TLS and put a small relay between the two. Debian's ffmpeg 7.1.5 in the server image reached the TLS step in a test against a closed port. Whether it reads our X2D's stream is checked after the deploy.
- While spooled holds the camera, Bambu Handy and Bambu Studio wait for it. spooled lets go 5 seconds after the last viewer.
- Every other eyes feature depends on this one connection being shared well.

## Not in this feature

- Saving pictures with a print: [print photos](../records/print-photos.md).
- A video of the whole print: [timelapse](timelapse.md).
- Automatic checks of the picture: [failure spotting](failure-spotting.md).
- A still for the assistants through MCP.

## How we know it works

Checked with a fake stream in the tests:

- Two live viewers and a still share one connection.
- A connection that opens and sends nothing is called busy after 15 seconds, and nothing retries it.
- A refused connection is called off, and only a new tap opens it again.
- The connection closes 5 seconds after the last viewer leaves.
- Pictures that stop for 15 seconds end every viewer's video.

Checked on the real X2D after the deploy:

- Live video with the chamber light on and off.
- Live video for ten minutes during a print.
- Two phones watching, and the printer sees one connection.
- Closing the card, and Bambu Handy can open its own view after 5 seconds.
- Bambu Handy showing the camera, and spooled says the camera is busy.
- A restart of the server during live video leaves no stuck connection.

## Open

- Does the camera see the whole plate? The owner can say from the first live view.
- Should the card say that the chamber light is off? It needs the light's state from the printer report.

## Sources

- Bambuddy: backend/app/services/camera.py, camera_fanout.py, camera_light.py, camera_profiles.py, backend/app/api/routes/camera.py, CHANGELOG entries for #1089, #1271, #1348, #2705, #2707, #3218
- spooled: docs/roadmap.md, docs/frontend.md, apps/api/src/domain/models/live-printer-status.ts, apps/api/src/infrastructure/printer/bambu-feed.ts
- Printer: docs/making/research/2026-12-01-bambuddy.md in the fab repository, and the coordinator's measurements on our X2D on 2026-12-03
