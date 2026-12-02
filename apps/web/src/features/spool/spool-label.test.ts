import { describe, expect, it } from "vitest"
import { labelShopLine, spoolAddress } from "./spool-label"

describe("spoolAddress", () => {
	it("is the spool's page on the address spooled is open at, with no key in it", () => {
		const address = spoolAddress("https://spooled.example", "0190")

		expect(address).toBe("https://spooled.example/spools/0190")
		expect(address).not.toMatch(/key|token|bearer/iu)
	})
})

describe("labelShopLine", () => {
	it("names the shop and the month, and never the grams", () => {
		expect(labelShopLine("Amazon", "2026-10-14")).toBe("Amazon, Oct 2026")
	})
})
