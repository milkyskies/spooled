export type Subscribed =
	| {
			readonly kind: "subscribed"
			readonly endpoint: string
			readonly keys: { readonly p256dh: string; readonly auth: string }
	  }
	// The browser has been told never to ask again.
	| { readonly kind: "blocked" }
	// The owner closed the question without answering it.
	| { readonly kind: "dismissed" }

export const keyBytes = (base64Url: string) => {
	const base64 = base64Url.replaceAll("-", "+").replaceAll("_", "/")
	const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")

	return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0))
}

const existingSubscription = async () => {
	const registration = await navigator.serviceWorker.getRegistration()

	return registration?.pushManager.getSubscription()
}

export const unsubscribeThisBrowser = async () => {
	const subscription = await existingSubscription()

	await subscription?.unsubscribe()
}

// Must run from a tap, because a browser asks for permission only then.
export const subscribeThisBrowser = async (publicKey: string): Promise<Subscribed> => {
	const permission = await Notification.requestPermission()

	if (permission === "denied") return { kind: "blocked" }

	if (permission !== "granted") return { kind: "dismissed" }

	await navigator.serviceWorker.register("/sw.js")
	const registration = await navigator.serviceWorker.ready

	// An earlier subscription can be dead or made for another server key, and a browser refuses a second key while one is held.
	await unsubscribeThisBrowser()

	const subscription = await registration.pushManager.subscribe({
		userVisibleOnly: true,
		applicationServerKey: keyBytes(publicKey),
	})
	const { endpoint, keys } = subscription.toJSON()
	const p256dh = keys?.p256dh
	const auth = keys?.auth

	if (!endpoint || !p256dh || !auth) {
		return Promise.reject(new Error("The browser gave no address and keys for alerts."))
	}

	return { kind: "subscribed", endpoint, keys: { p256dh, auth } }
}
