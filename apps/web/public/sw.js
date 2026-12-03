// This worker shows alerts and opens the app when one is tapped. It has no fetch handler and keeps no files, so it can never serve an old app.

self.addEventListener("install", () => self.skipWaiting())

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

// A browser requires a notification for every push, so a message that cannot be read still shows one.
const readMessage = (data) => {
	const fallback = { title: "spooled", body: "Open spooled to see what happened.", path: "/" }

	// biome-ignore lint/plugin: the worker is a plain script without Effect, and PushMessageData.json throws on a message that is not JSON.
	try {
		return { ...fallback, ...data?.json() }
	} catch {
		return fallback
	}
}

const alertOptions = ({ body, path, tag }) => ({
	body,
	tag,
	data: { path },
	icon: "/icons/icon-192.png",
	badge: "/icons/badge-96.png",
})

// A countdown replaces the one before it without a sound or a buzz, and stays until the next one or the end of the print.
const countdownOptions = (message) => ({
	...alertOptions(message),
	silent: true,
	renotify: false,
	requireInteraction: true,
})

// A browser requires a notification for every push, so the end of a countdown shows its last one and then takes it away.
const endCountdown = async (message) => {
	await self.registration.showNotification(message.title, {
		...alertOptions(message),
		silent: true,
	})

	const shown = await self.registration.getNotifications({ tag: message.tag })

	for (const notification of shown) notification.close()
}

self.addEventListener("push", (event) => {
	const message = readMessage(event.data)

	if (message.kind === "countdownEnded") {
		event.waitUntil(endCountdown(message))

		return
	}

	event.waitUntil(
		self.registration.showNotification(
			message.title,
			message.kind === "countdown" ? countdownOptions(message) : alertOptions(message),
		),
	)
})

const pageAt = (path) => {
	const url = new URL(path, self.location.origin)

	return url.origin === self.location.origin ? url.href : self.location.origin
}

const open = async (url) => {
	const [page] = await self.clients.matchAll({ type: "window", includeUncontrolled: true })

	if (!page) return self.clients.openWindow(url)

	// A browser refuses to move a page this worker does not control yet.
	return page
		.focus()
		.then((focused) => focused.navigate(url))
		.catch(() => self.clients.openWindow(url))
}

self.addEventListener("notificationclick", (event) => {
	event.notification.close()
	event.waitUntil(open(pageAt(event.notification.data?.path ?? "/")))
})
