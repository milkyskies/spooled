# Phone app on the home screen

spooled's screens are a web page that the server serves at its own address. The owner opens it in a browser, types the address and, on the first visit, pastes a key. The documents say the page "must also work on a phone and install as an app". The page has no icon file, no manifest and no service worker today, so the browser has nothing to install. Its tab title is always "spooled". The server lives at home, on the same network as the printer, and the address is a plain home network address.

With this feature, the owner adds spooled to the phone's home screen. It opens full screen with its own icon, and on a desktop browser the tab title shows progress, such as "62% · spooled", while a print runs. Example: the owner looks at the phone's home screen in a queue at the shop, taps the spooled icon, and sees the printer card without typing an address.

Bambuddy is installable as an app, shows progress in the tab title and draws a small progress ring in place of the tab icon. Its changelog has bugs worth reading before we build ours. Per that changelog, Chrome on Android stopped offering to install by itself in 2022, so a site needs its own Install button. iPhone has no install button at all, only Safari's "Add to Home Screen". Icons with no padding were cut at the corners on both. A tab hidden for five minutes froze its title, because browsers slow down the timers of hidden tabs. And after every update an installed copy kept the old files.

**Status.** proposed, not built. [Phone alerts](../eyes/phone-alerts.md) added icons, a manifest with a name and a start address, and a service worker for push and taps only. Full screen, icons with padding (plain and maskable) and persistent storage for the key are built, untried on the owner's phone. Saved page files, the install button, the update bar and the title are not built · **Owns.** installing spooled as a phone app, progress in the tab title, and opening it away from home · **Needs.** nothing for the title. A secure address for the install · **Size.** medium

## Decision

Proposal, in three parts the owner can take one at a time.

1. **Installable app.** A manifest with the name "spooled", full-screen display, icons with padding around the picture, and the page's colours. A small service worker that keeps the page's own files so the app opens at once. It never keeps the printer's numbers or the data, because stale numbers look live.
2. **Progress in the tab title.** While a print runs, the title is the percent and the plate, such as "62% · hook coupons · spooled". Idle, it is "spooled". The favicon becomes a ring if the owner wants, which is extra. This is for a desktop browser. An installed phone app has no tab title to show.
3. **Away from home.** The server stays on the home network. The owner reaches it from outside only through a private network tool such as a VPN, never through a public address. Nothing is opened to the internet.

Reasons for part 3: the API is protected by one key kept in the page's storage, and the same server speaks to the printer with its access code and holds the shop's money. Bambuddy's own changelog lists two security advisories where someone could get in without signing in. A public address makes the key the only wall. A private network makes the server invisible from outside.

A secure address is a hard requirement for part 1. Browsers install an app and run a service worker only on a secure address (HTTPS), apart from the computer's own localhost. spooled already answers over HTTPS at its own home address, seen from the Mac on 2026-12-01. Whether the phone trusts the same certificate, at home and away, is not checked.

## Behaviour

1. The owner opens spooled on the phone at its secure address.
2. On Android, an "Install" button appears in the settings. A tap shows the phone's own install question. On iPhone the same place shows two lines of text: "Tap Share, then Add to Home Screen". There is no way to start that from the page.
3. The icon appears on the home screen. A tap opens spooled full screen, signed in.
4. While a print runs on a desktop browser, the tab shows its progress.
5. When a new version of spooled is deployed, the next time the app opens or comes back to the front it loads the new version. If an update arrives while the app is open, a bar says "A new version is ready. Reload". The owner taps it.

## Edge cases

| Situation | What happens |
|---|---|
| The address is plain HTTP | No install button, and no service worker. The page still works in the browser. The settings page says "installing needs a secure address" |
| Safari's page and the installed app on iPhone | They may keep separate storage, so the key typed in Safari may not be there in the installed app. Not checked. The first launch then asks for the key again, as it does today |
| The key is revoked | The app gets a refusal, clears the key, and asks for a new one. This is today's behaviour |
| Every merge to main deploys | The service worker never keeps the page itself for long. It asks the server for the page first and falls back to the saved copy only when the server cannot be reached. Bambuddy keeps files by their changing names and drops the old ones when a new page arrives |
| The new files and the old API disagree | The page checks the server's version on each start. If it differs, the app shows "A new version is ready. Reload" and does not call the API with the old shape |
| The server is down | The saved page opens and shows "spooled cannot be reached", with the time of the last data kept off screen. It does not show old printer numbers |
| The phone is off the home network and no private network is on | "Cannot reach spooled. Is your private network on?" |
| The tab is hidden for a long time | The browser slows its timers, so the title may freeze. Bambuddy fixed this by pushing updates from the server. spooled polls every few seconds, so a hidden tab will lag. The title updates the moment the tab is seen. Accepted unless the owner objects |
| The owner has the app on two phones and a computer | Each has its own copy of the page and the same data |
| Print finishes with the app closed | Nothing in this feature. Alerts are in [phone alerts](../eyes/phone-alerts.md) |
| A very small phone or a notch | The page already respects safe areas, as the front end rules say |
| The browser has no service worker | The page works as today, without install |

## Errors

| Failure | What the owner is told | What is kept |
|---|---|---|
| The install is refused by the phone | Nothing from spooled. The phone explains | Nothing |
| The service worker cannot start | Nothing | The page works without it |
| The saved page is damaged | "Reload" bar. A reload gets the new page | Nothing |
| The private network is slow | The page loads slowly. Photos load last | The page's saved files |

## Alternatives

- **A native app.** The only way to get a live lock screen card and instant alerts on iPhone, and a separate project with signing and updates for one user.
- **A bookmark in the browser.** Works now, needs nothing, and has no icon, no full screen and no update handling.
- **A public address behind a login.** Simple to reach, and every attacker on the internet can reach it too.
- **A tunnel service that exposes the server to the internet.** Easier than a private network, and also a public address.

## Consequences

- The owner gets an icon and a full-screen app.
- spooled needs a certificate and a name. That is a task outside spooled.
- A service worker is a source of stale-page bugs. Every merge deploys, so the update path must be tested, not assumed.
- Alerts and the photo in alerts depend on this feature. See [phone alerts](../eyes/phone-alerts.md).

## Not in this feature

- Alerts that arrive when the app is closed: [phone alerts](../eyes/phone-alerts.md).
- The countdown on the lock screen: [lock screen countdown](../eyes/lock-screen-countdown.md).
- The camera picture: [camera](../eyes/camera.md).
- Maintenance reminders: [maintenance](maintenance.md).

## How we know it works

- On a secure address, a desktop browser and an Android phone both offer to install. An iPhone adds it from Safari.
- After a deploy, an installed app on the old version asks to reload and then works.
- With the server stopped, the app opens and says it cannot reach the server.
- With a print running, a desktop tab shows the percentage, and without one it shows "spooled".
- On the real phone away from home: open the app on mobile data with the private network on, then off.

## Open

- Is a private network tool already on the owner's Android phone? The owner answers.
- Does the phone trust spooled's HTTPS certificate, at home and away? Not checked.
- Does the installed app on the owner's phone keep the key? Not checked.
- Is a lagging title in a hidden tab acceptable?

## Sources

- Bambuddy: frontend/public/manifest.json, frontend/public/sw.js, frontend/public/sw-register.js, frontend/src/hooks/usePrintProgressTitle.ts, CHANGELOG entries for #1460, #2693, #2754, #3607, #3419
- spooled: apps/web/index.html, apps/web/vite.config.ts, apps/web/src/services/api/api-key.ts, apps/api/src/presentation/http/frontend.ts, docs/frontend.md, docs/roadmap.md
