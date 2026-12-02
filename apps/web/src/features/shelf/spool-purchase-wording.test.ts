import { describe, expect, it } from "vitest"
import { effectLines } from "@/features/shelf/spool-purchase-wording"

describe("effectLines", () => {
	it("names the prints, the cash total and a closed year", () => {
		const lines = effectLines({
			printCount: 14,
			costChangeYen: 1000,
			cashOutChangeYen: 1000,
			years: [{ year: 2025, spoolPurchasesChangeYen: 1000, closed: true }],
		})

		expect(lines[0]).toContain("14 prints use this spool")
		expect(lines[0]).toContain("up ")
		expect(lines).toContainEqual(expect.stringContaining("The 2025 report was closed and changes"))
	})
})
