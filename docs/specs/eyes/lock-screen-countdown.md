# Countdown on the phone's lock screen

An iPhone can show a small live card on the lock screen: the plate's name, a progress bar and the time left, updating by itself. Apple calls it a Live Activity. The owner would see "Hook coupons, 62 percent, 48 min" without unlocking the phone.

Bambuddy offers this through a third-party app named Notify!, reached over the internet at the app's gateway. What the app costs is not checked. Bambuddy's server sends the app's service the printer's progress every 60 seconds, and the service drives the card on the phone. Bambuddy also drives home-screen widgets the same way. The code is about 1,700 lines in four files, and most of it handles one problem: the service allows only five devices to hold a card, and a repeated start request eats one.

A web app cannot start a Live Activity. As far as I know the feature belongs to native iPhone apps, and Apple has no web version of it. That is not checked against Apple's current rules. spooled today is a web app with no native part and no way to message the phone at all.

**Status.** the closest web version is built (task 3, refs #45). A live card is not built · **Owns.** the decision about a lock screen countdown · **Needs.** [phone alerts](phone-alerts.md), an iPhone, and either a native app or a third-party service · **Size.** large

## Decision

Proposal: do not build a live lock screen card. Give the owner the same facts in ways a web app can deliver.

1. The alert at the start of a print says when it will end: "Hook coupons started, done at 16:40".
2. The installed web app shows progress in its own screen, and in the title of a desktop browser tab ([phone app](../upkeep/phone-app.md)).
3. The alert when the print finishes comes as already specified in [phone alerts](phone-alerts.md).

Reason: a countdown card needs either a native iPhone app, which is a separate project with its own build and store rules, or a third-party service that receives the print's name, progress and end time every minute. For one owner with one printer and one phone, a start alert with the end time and a finish alert cover most of the use. The owner can overrule this. The rest of this file says what the feature would need if they do.

## As built

An installed web app on Android cannot draw a live card or tick a clock. The server sends a web push once a minute and only when the text changed. The service worker shows it as a silent notification with the tag `print-countdown`, `renotify: false` and `requireInteraction: true`, so each push replaces the last. It reads "Hook coupons · 62%" over "40 min left · done at 16:40", Japan time, and "· paused" while paused. After 3 minutes without a report it says so. At the end of the print the worker shows one notification, because browsers demand one for each push, and closes every notification with the tag. The setting `printCountdown` is off by default, and quiet hours do not apply to it. Between two pushes the minutes do not tick.

Not checked on a real phone: whether Chrome keeps the notification on the lock screen, and push delivery with real VAPID keys.

## Behaviour if built

1. The owner connects the phone once in Settings. This stores the phone's identity on the server.
2. A print starts. spooled starts a card on the phone with the plate's name and the end time.
3. Once a minute, or on a change in the end time, spooled updates the card.
4. The print ends. spooled ends the card with the result: finished, failed or cancelled.

A card's countdown can run on the phone's own clock from one end time, so a per-minute update only has to correct the estimate. That would keep traffic low. Not checked whether the third-party service supports a countdown driven by one end time.

## Edge cases

| Situation | What happens |
|---|---|
| The print is paused | The card stops counting and says "Paused". It does not keep running toward an end time that no longer holds |
| The printer's time estimate jumps, as at the first layer or after a pause | The card updates to the new time. The estimate is the printer's and can be wrong |
| The printer's report stops | After 3 missed minutes the card says "No report from the printer" with the time of the last one. It does not keep counting |
| The server restarts during a print | The card stays on the phone with its last values. After the restart spooled finds the running print again, remembers which card belongs to it, and resumes updating. Bambuddy writes down its intent before starting a card, because after a crash it must never start a second one by accident |
| A start request fails with no answer | spooled does not repeat it blindly. Bambuddy found that a repeated start can use up one of the service's five device slots |
| A print starts from Bambu Studio | Same as any print. The card shows the name the printer reports |
| A print cancelled on the printer's screen | The card ends as "Cancelled" on the next report |
| Two prints in a row | The first card ends before the second starts. Two cards never show at once |
| The phone is offline | The service keeps the last values. The card updates when the phone is back |
| The owner switches the feature off while a card shows | The card is ended at once |
| The service is down | Cards go stale. The alerts in [phone alerts](phone-alerts.md) still arrive, since they use a different path |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The service refuses the credentials | In the app: "the lock screen service did not accept the key" | The setting stays off until fixed |
| Five cards are already open on other devices | "The service allows five devices" | Nothing |
| An update fails | Nothing | The next minute's update goes as usual |

## What leaves the home network

Each update tells the third-party service the plate's name, progress and end time, with the phone's service key. That is a record of when the owner prints and what. Whether the owner minds is a decision, not a finding.

## Alternatives

- **A native iPhone app.** The only way to get a Live Activity without a middleman. It means building, signing and updating an app for one user.
- **Bambu's own app.** Whether Bambu's app can show a lock screen card for our X2D, and whether that needs Bambu's cloud, is not checked.
- **A repeating notification.** Built as the closest web version: silent, replacing itself, off by default.
- **A countdown inside the installed web app only.** Needs the app open. The owner can already have it, and it adds nothing the progress screen lacks.

## Consequences

- Not building it saves a dependency on a small outside service and its five device limit.
- The owner has no live card, and must open the app or wait for an alert.
- If the owner later uses a native app for another reason, this card is cheap to add then.

## Not in this feature

- What each alert says and when it is sent: [phone alerts](phone-alerts.md).
- Progress shown in a browser tab: [phone app](../upkeep/phone-app.md).
- A picture of the plate: [camera](camera.md).

## How we know it works

If built:

- A fake print from start to finish moves the card through running, paused and finished.
- A restart of the server in the middle of a print leaves exactly one card.
- Cutting the printer's reports for 4 minutes changes the card to "No report".
- On the real phone: start a print from Studio, lock the phone, and compare the card with the printer's screen at three moments.

## Open

- Does the owner want a card enough to accept a third-party service or a native app? The owner decides.
- Does the third-party service accept a countdown from one end time, and what does it cost? Not checked.

## Sources

- Bambuddy: backend/app/services/notify_live_activities.py, notify_client.py, notify_worker.py, notify_widgets.py
- spooled: apps/api/src/domain/models/live-printer-status.ts, apps/api/src/domain/services/print-tracker.ts
