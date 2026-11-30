import { describe, expect, it } from "vitest"
import { fitWithin, keepsAsIs } from "@/features/shared/shrink-picture"

describe("fitWithin", () => {
	it("scales the longest edge down and keeps the shape", () => {
		expect(fitWithin({ width: 4000, height: 3000 }, 1600)).toEqual({ width: 1600, height: 1200 })
		expect(fitWithin({ width: 3000, height: 4000 }, 1600)).toEqual({ width: 1200, height: 1600 })
	})

	it("never scales up or to nothing", () => {
		expect(fitWithin({ width: 300, height: 200 }, 1600)).toEqual({ width: 300, height: 200 })
		expect(fitWithin({ width: 10000, height: 1 }, 1600)).toEqual({ width: 1600, height: 1 })
	})
})

const limits = { untouchedBytes: 600 * 1024, longestEdge: 1600 }

describe("keepsAsIs", () => {
	it("keeps a small picture of a served type and redraws the rest", () => {
		expect(keepsAsIs({ type: "image/webp", size: 1000 }, limits)).toBe(true)
		expect(keepsAsIs({ type: "image/jpeg", size: 5_000_000 }, limits)).toBe(false)
		expect(keepsAsIs({ type: "image/heic", size: 1000 }, limits)).toBe(false)
	})
})
