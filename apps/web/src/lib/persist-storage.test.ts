import { describe, expect, it, vi } from "vitest"
import { requestPersistentStorage } from "./persist-storage"

describe("requestPersistentStorage", () => {
	it("asks the browser to keep the storage and reports its answer", async () => {
		const persist = vi.fn(async () => true)

		expect(await requestPersistentStorage({ persist })).toBe(true)
		expect(persist).toHaveBeenCalledOnce()
	})

	it("reports false when the browser refuses", async () => {
		expect(await requestPersistentStorage({ persist: async () => false })).toBe(false)
	})

	it("reports false when the browser has no storage manager", async () => {
		expect(await requestPersistentStorage(undefined)).toBe(false)
		expect(await requestPersistentStorage({})).toBe(false)
	})

	it("reports false when the request throws", async () => {
		const persist = async () => {
			throw new TypeError("blocked")
		}

		expect(await requestPersistentStorage({ persist })).toBe(false)
	})
})
