import { describe, expect, it, vi } from "vitest"
import { openFullscreen } from "./fullscreen"

describe("openFullscreen", () => {
	it("asks the element for full screen and locks landscape", async () => {
		const target = { requestFullscreen: vi.fn(async () => {}) }
		const orientation = { lock: vi.fn(async () => {}) }

		await openFullscreen(target, orientation)

		expect(target.requestFullscreen).toHaveBeenCalledOnce()
		expect(orientation.lock).toHaveBeenCalledWith("landscape")
	})

	it("stays in full screen when the browser refuses the orientation lock", async () => {
		const target = { requestFullscreen: vi.fn(async () => {}) }
		const orientation = { lock: vi.fn(async () => Promise.reject(new Error("not supported"))) }

		await expect(openFullscreen(target, orientation)).resolves.toBeUndefined()
		expect(target.requestFullscreen).toHaveBeenCalledOnce()
	})
})
