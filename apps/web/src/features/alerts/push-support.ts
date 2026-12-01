export type PushSupport = "supported" | "insecure" | "unsupported"

interface Browser {
	readonly isSecureContext: boolean
	readonly hasServiceWorker: boolean
	readonly hasPush: boolean
	readonly hasNotification: boolean
}

// A browser hides the service worker on an address that is not secure, so that check comes first.
export const pushSupportOf = (browser: Browser): PushSupport => {
	if (!browser.isSecureContext) return "insecure"

	if (!browser.hasServiceWorker || !browser.hasPush || !browser.hasNotification) {
		return "unsupported"
	}

	return "supported"
}

export const pushSupport = () =>
	pushSupportOf({
		isSecureContext: window.isSecureContext,
		hasServiceWorker: "serviceWorker" in navigator,
		hasPush: "PushManager" in window,
		hasNotification: "Notification" in window,
	})
