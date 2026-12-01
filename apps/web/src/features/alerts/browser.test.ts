import { describe, expect, it } from "vitest"
import { phoneLabel } from "@/features/alerts/phone-label"
import { keyBytes } from "@/features/alerts/push-subscription"
import { pushSupportOf } from "@/features/alerts/push-support"

const able = {
	isSecureContext: true,
	hasServiceWorker: true,
	hasPush: true,
	hasNotification: true,
}

describe("pushSupportOf", () => {
	it("says the address is not secure before it blames the browser", () => {
		expect(pushSupportOf({ ...able, isSecureContext: false, hasServiceWorker: false })).toBe(
			"insecure",
		)
	})

	it("needs a service worker, push and notifications", () => {
		expect(pushSupportOf(able)).toBe("supported")
		expect(pushSupportOf({ ...able, hasPush: false })).toBe("unsupported")
		expect(pushSupportOf({ ...able, hasNotification: false })).toBe("unsupported")
	})
})

describe("phoneLabel", () => {
	it("names Android before the Linux it also reports", () => {
		const userAgent =
			"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36"

		expect(phoneLabel(userAgent)).toBe("Android phone, Chrome")
	})

	it("names the browser that also calls itself Chrome", () => {
		const userAgent =
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0"

		expect(phoneLabel(userAgent)).toBe("Windows computer, Edge")
	})

	it("still names a browser it does not know", () => {
		expect(phoneLabel("curl/8")).toBe("Unknown device")
	})
})

describe("keyBytes", () => {
	it("reads a key written in the address-safe alphabet without padding", () => {
		expect([...keyBytes("-_8")]).toEqual([251, 255])
	})
})
