# Phone alerts

A print takes hours, and the owner is not looking at the printer. The only way to learn that the hook coupons finished, or that the printer stopped on an error at 02:00, is to open an app and look. spooled sees all of it, because it follows the printer's reports, but it tells nobody.

With this feature, spooled sends a short message to the owner's phone when something happens that the owner would want to know about. Example: "Hook coupons finished, 2 h 14 min, 38 g", with a picture of the plate. Another example: "The printer stopped: the filament in slot 2 ran out". Bambuddy sends about 25 kinds of message through a dozen services. Most of them serve print farms. This spec keeps the few that matter to one owner with one printer.

Bambuddy once had browser push built in. Its changelog says it was replaced with standard notification services (ntfy, Pushover, Telegram and others), and gives no reason. spooled's web app has no push code at all today, and the server has no way to message anyone.

**Status.** built in part, see [As built](#as-built), not tried on the owner's phone · **Owns.** which events send a message, when messages are held, the daily digest, what a message carries and what leaves the home network · **Needs.** the printer connection, a way to reach the phone, and for the photo the [camera](camera.md) · **Size.** large

## Decision

Proposal for the events, all switchable one by one:

| Event | Default | Note |
|---|---|---|
| Print finished | on | Time taken and grams. With a photo when the camera works |
| Print failed or cancelled | on | The reason when [failure reasons](../records/failure-reasons.md) knows it |
| Printer stopped on a problem | on | The printer's error codes in words, from [printer errors](../control/printer-errors.md) |
| Printer lost during a print | on | Only after 5 minutes without a report. The 5 minutes is mine, not Bambuddy's |
| Filament too low for the next print | off | From [filament shortfall](../spools/filament-shortfall.md) |
| Progress at 25, 50 and 75 percent | off | Bambuddy's milestones. They gave false messages on an A1 mini that reports 85 percent while heating, so spooled would wait for the first layer. Not checked on the X2D |
| Pause coming up | off | Bambuddy warns 5 minutes before a planned pause. Our plates have none yet |

Proposal for delivery: use Web Push to the installed web app described in [the phone app](../upkeep/phone-app.md), and keep an alert list inside the app as the record. Web Push needs the app on the home screen, a secure address and permission from the owner. On an iPhone the app must be installed first. That comes from Apple's documentation as I remember it and is not checked on the owner's phone. The alternative is ntfy, a small service that does only this. See Alternatives.

The owner's phone is Android, as the owner said on 2026-12-01.

An alert never starts, stops or heats anything. Buttons in an alert open spooled on the right page. They do not act on the printer. The one exception is the answer to "how did the print come out", which changes a record and nothing else. It belongs to [outcome question](../records/outcome-question.md).

## Behaviour

1. The owner opens Settings, then Alerts, and allows alerts on this phone. spooled sends a test alert at once.
2. Each event has a switch. Quiet hours and the daily digest are two more rows (see below).
3. A print ends. The server sends one alert for that print. If the camera works, it waits up to 20 seconds for a picture, then sends with or without it. The 20 seconds is mine.
4. The owner taps the alert. The app opens on that print's page.
5. The alert list in the app shows every alert sent, with whether it was delivered, so a missed alert can be found later.

### Quiet hours

The owner sets a start and an end time, such as 23:00 to 07:00, using the server's clock. Bambuddy drops alerts in quiet hours without a trace. Proposal: spooled holds them and sends one summary message when quiet hours end, so nothing is lost. Which events, if any, break through quiet hours is for the owner to decide. Default: none.

### Daily digest

One message at a chosen time, such as 08:00. Proposal for the content: prints finished and failed since the last digest, spools that are low, and the orders the owner has to ship today, because spooled knows the orders and Bambuddy does not. The digest is sent even when its time falls inside quiet hours. Bambuddy once lost digests that fell in quiet hours and ones that failed to send, and fixed both: a failed digest is kept for the next one and entries older than two days are dropped.

## As built

Built with Web Push, the list of alerts, the phone registrations, a switch per event and quiet hours. The [data model](../../data-model-phase-2.md#p-phone-alerts) holds the rules.

- The events are print finished, print failed or cancelled, printer stopped on a problem and printer lost during a print, all on by default. A problem shows the printer's own code, such as 0300-8004, because [printer errors](../control/printer-errors.md) is not built. A failed print gives no reason.
- Nothing breaks through quiet hours, which are off by default and follow Japan time. A test alert goes through, because the person holding the phone asked for it.
- An end nobody saw gives no alert.
- One printer-lost alert is sent per print, even when the printer is lost twice.
- Not built: the filament shortfall alert, the progress milestones, the planned pause alert, the daily digest, the answer buttons on the alert itself (the alert of a finished print links to the confirm page of [the question after a print](../records/outcome-question.md)), the photo, turning alerts off for a test print, and hiding plate names.
- Alerts are not tried on the owner's phone. The server needs the push keys first (`apps/api/.env.example`).

## Edge cases

| Situation | What happens |
|---|---|
| The printer repeats the same error in every report | One alert per problem. The next alert for the same problem comes only after the printer has cleared it |
| The server restarts while a problem is still listed | The alert already sent is remembered in the database, so no second alert follows. Bambuddy sent every listed error again after each restart until it stored them |
| A print finishes while the server is down or deploying | On the first report after reconnecting, the finish is sent late, marked "reported late", if it happened within the last 6 hours. Older ones are only recorded. The 6 hours is mine |
| The first report after a connection shows a print as finished that was already recorded | No second alert. One alert per print |
| A cancelled print | Alert "cancelled", not "failed", when the printer's cancel codes say so |
| Two phones are signed in | Both get the alert. The alert list shows one entry |
| An assistant records an outcome while the owner reads the alert | The first answer stands. The later one is shown to its sender and may replace it, and the history keeps both |
| The owner is in another time zone | Quiet hours and digest follow the server's clock, so they stay on home time. The settings page says so |
| The owner's phone is off or has no network | The push service keeps the alert for a while. Not checked how long. The alert list in the app shows it either way |
| The picture cannot be loaded because the phone is away from home | The alert shows text only. Reaching spooled from outside is in [the phone app](../upkeep/phone-app.md) |
| Alerts for a test print | Same as any print. The owner can turn off alerts for a print marked as a test |

### Answer buttons

An alert for a finished print can carry "Good" and "Needs a look" buttons. Bambuddy's source warns about one trap. Chat apps and mail scanners open every link in a message to build a preview. A button that records an answer on a plain link would be pressed by a robot. Bambuddy shows a confirmation page on a link opened that way, and records only on a real tap. spooled does the same. Two phones tapping together: the first answer stands, and the second tap shows what was recorded and offers to change it.

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The push service cannot be reached | Nothing at that moment. The app's alert list marks the alert "not delivered" | The alert is retried, through [events and actions](../records/events-and-actions.md), with growing waits for 15 minutes, then stays in the list. The wait ends at 15 minutes by my choice |
| The push service refuses the phone (the app was removed) | The next time the app opens: "this phone no longer receives alerts" | The phone's registration is deleted |
| The photo cannot be taken | Nothing | The alert goes without it |
| Sending is slow | Nothing | A short connect limit keeps a dead internet connection from blocking the server's database, as in Bambuddy's fix for a database lock |
| The server is down | No alerts at all, and nothing says so | Open: see below |

## What leaves the home network

- With Web Push: the alert text goes, encrypted for the phone, through the push service of the phone's maker (Apple, Google or Mozilla). The service sees that a message passed, its size and its time, not its words. Push messages are small (a few kilobytes, not checked against today's limits), so a picture cannot ride inside. The phone fetches the picture from spooled when it shows the alert, which works only at home or over a private link.
- With ntfy on its public server: the text and picture go to that server, and ntfy's documents call the topic name "essentially a password". The documents read mention no end-to-end encryption.
- With a self-run ntfy: the text stays home, but the phone has to reach the home server to read it. On an iPhone the server also passes a wake-up through ntfy.sh, and ntfy's known issues say an iPhone that cannot reach the server shows only "New message". On Android the app keeps its own connection to the server, so away from home nothing arrives until a private network is on.
- The access code, serial number and key never go in a message. Plate names do. A plate name such as "hook coupons" is harmless today, and a design with a customer's name would not be, so the alert text can hide plate names (open).

## Alternatives

- **ntfy.** Simpler for spooled to send, shows pictures on Android, and has action buttons (up to three). It costs a second service, and spooled is reachable only at home, so its text does not reach a phone that is away unless the public server is used. Whether pictures and buttons work on an iPhone was not found in its documents. It can be added later as a second way to deliver the same alert.
- **Let Moss or Muse pass the message on.** They already talk to the owner. It would put alerts on a third party's uptime, and nothing says they run at 02:00.
- **The Bambu phone app.** It sends its own alerts. The X2D stays on the cloud with Developer Mode off, so Bambu Handy keeps sending them. Which events Handy covers for our X2D is not checked.
- **Email.** Needs no new app, and arrives late and unseen.

## Consequences

- The owner can leave a print alone and be pulled back only when it matters.
- spooled gains a list of alerts and a setting per event, which must be kept in step with the printer's events.
- If the server is down, nobody learns that. A check from outside the home, such as a free "dead man" ping service, would send the server's address out. The owner decides whether that is worth it.

## Not in this feature

- The question "how did it come out": [outcome question](../records/outcome-question.md).
- The lock screen countdown: [lock screen countdown](lock-screen-countdown.md).
- Sending a picture to a service that judges it: [failure spotting](failure-spotting.md).

## How we know it works

- A fake finished report produces exactly one alert, and sending the same report again produces none.
- Restarting the server in the middle of a listed problem sends nothing new.
- With the push service blocked, the alert list shows "not delivered", and unblocking it delivers within 15 minutes.
- A link opened by a preview robot records no answer.
- On the real X2D and the real phone: finish a short print, cancel one, and open the door during one to cause an error.

## Open

- Does an alert arrive at once on the owner's own Android phone after hours without touching it? Battery saving differs by phone maker. Checked on the phone.
- Web Push or ntfy? The proposal is Web Push, because an alert away from home is the point of the feature. The owner decides.
- Which events, if any, break through quiet hours? The owner decides.
- Does the owner want a check from outside the home for a dead server?

## Sources

- Bambuddy: backend/app/services/notification_service.py, hms_notified.py, print_confirmation.py, CHANGELOG entries for #3211, #3486, #3502, #2547, #1898, #2770 and the daily digest fix
- spooled: apps/api/src/application/use-case/follow-printer.ts, apps/api/src/domain/services/print-tracker.ts, docs/roadmap.md, docs/frontend.md
- ntfy, read on 2026-12-01: docs.ntfy.sh (config, publish, subscribe/phone, known-issues, privacy)
