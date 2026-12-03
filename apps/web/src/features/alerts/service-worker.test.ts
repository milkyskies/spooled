import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8")

const origin = "https://spooled.example"

type Listener = (event: object) => void

// Runs the worker against a stand-in for the browser's worker scope.
const startWorker = (pages: ReadonlyArray<object> = [], shown: ReadonlyArray<object> = []) => {
	const listeners = new Map<string, Listener>()
	const scope = {
		location: { origin },
		addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
		skipWaiting: vi.fn(),
		clients: {
			claim: vi.fn(),
			matchAll: vi.fn(async () => pages),
			openWindow: vi.fn(async () => undefined),
		},
		registration: {
			showNotification: vi.fn(async (_title: string, _options: object) => undefined),
			getNotifications: vi.fn(async () => shown),
		},
	}

	new Function("self", source)(scope)

	// Resolves once everything the handler asked the browser to wait for is done.
	const dispatch = async (type: string, event: object) => {
		const waits: Array<unknown> = []

		listeners.get(type)?.({ ...event, waitUntil: (work: unknown) => waits.push(work) })
		await Promise.all(waits)
	}

	return { listeners, scope, dispatch }
}

const tapped = (path: string | undefined) => ({
	notification: { close: vi.fn(), data: path === undefined ? undefined : { path } },
})

describe("the service worker", () => {
	let worker: ReturnType<typeof startWorker>

	beforeEach(() => {
		worker = startWorker()
	})

	it("handles push and tap only, so that it can never serve an old app", () => {
		expect([...worker.listeners.keys()].toSorted()).toEqual([
			"activate",
			"install",
			"notificationclick",
			"push",
		])
		expect(source).not.toMatch(/caches|fetch\(/u)
	})

	it("shows the alert it was sent, replacing one with the same tag", async () => {
		const message = { title: "Hook finished", body: "2 h 14 min", path: "/prints/a", tag: "end:1" }

		await worker.dispatch("push", { data: { json: () => message } })

		expect(worker.scope.registration.showNotification).toHaveBeenCalledWith(
			"Hook finished",
			expect.objectContaining({ body: "2 h 14 min", tag: "end:1", data: { path: "/prints/a" } }),
		)
	})

	it("shows a countdown without a sound, to stay until the next one replaces it", async () => {
		const message = {
			title: "Hook · 62%",
			body: "48 min left",
			path: "/",
			tag: "print-countdown",
			kind: "countdown",
		}

		await worker.dispatch("push", { data: { json: () => message } })

		expect(worker.scope.registration.showNotification).toHaveBeenCalledWith(
			"Hook · 62%",
			expect.objectContaining({
				tag: "print-countdown",
				silent: true,
				renotify: false,
				requireInteraction: true,
			}),
		)
	})

	it("does not make a sound or stay for an ordinary alert", async () => {
		await worker.dispatch("push", {
			data: { json: () => ({ title: "Done", body: "", path: "/", tag: "a" }) },
		})

		const [, options] = worker.scope.registration.showNotification.mock.calls[0] ?? []

		expect(options).not.toHaveProperty("silent")
		expect(options).not.toHaveProperty("requireInteraction")
	})

	it("takes the countdown away at the end of the print, after showing a notification as the browser requires", async () => {
		const countdown = { close: vi.fn() }
		const ending = startWorker([], [countdown])
		const message = {
			title: "Print over",
			body: "",
			path: "/",
			tag: "print-countdown",
			kind: "countdownEnded",
		}

		await ending.dispatch("push", { data: { json: () => message } })

		expect(ending.scope.registration.showNotification).toHaveBeenCalled()
		expect(ending.scope.registration.getNotifications).toHaveBeenCalledWith({
			tag: "print-countdown",
		})
		expect(countdown.close).toHaveBeenCalled()
	})

	it("still shows a notification for a message it cannot read", async () => {
		await worker.dispatch("push", {
			data: {
				json: () => {
					// biome-ignore lint/plugin: the browser's PushMessageData.json throws on a message that is not JSON, and this stands in for it.
					throw new SyntaxError("not JSON")
				},
			},
		})

		expect(worker.scope.registration.showNotification).toHaveBeenCalledWith(
			"spooled",
			expect.objectContaining({ data: { path: "/" } }),
		)
	})

	it("opens the alert's page in a new window when spooled is closed", async () => {
		const event = tapped("/prints/a")

		await worker.dispatch("notificationclick", event)

		expect(event.notification.close).toHaveBeenCalled()
		expect(worker.scope.clients.openWindow).toHaveBeenCalledWith(`${origin}/prints/a`)
	})

	it("brings an open window forward and moves it to the alert's page", async () => {
		const page = { focus: vi.fn(), navigate: vi.fn(async () => undefined) }

		page.focus.mockResolvedValue(page)
		const open = startWorker([page])

		await open.dispatch("notificationclick", tapped("/prints/a"))

		expect(page.navigate).toHaveBeenCalledWith(`${origin}/prints/a`)
		expect(open.scope.clients.openWindow).not.toHaveBeenCalled()
	})

	it("opens a new window when the open one cannot be moved", async () => {
		const page = { focus: vi.fn(), navigate: vi.fn() }

		page.focus.mockResolvedValue(page)
		page.navigate.mockRejectedValue(new TypeError("not controlled"))
		const open = startWorker([page])

		await open.dispatch("notificationclick", tapped("/prints/a"))

		expect(open.scope.clients.openWindow).toHaveBeenCalledWith(`${origin}/prints/a`)
	})

	it("never opens another site", async () => {
		await worker.dispatch("notificationclick", tapped("https://elsewhere.example/"))

		expect(worker.scope.clients.openWindow).toHaveBeenCalledWith(origin)
	})
})
