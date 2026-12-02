import { describe, expect, it } from "vitest"
import { CompetitorSnapshot } from "@/models/competitor-snapshot"
import { groupByCompetitor, imageUrlsOf, priceChange } from "./competitor-groups"

const snapshot = (url: string, priceYen: number, takenAt: string) =>
	new CompetitorSnapshot({
		id: `${url}-${takenAt}`,
		listingId: "l-1",
		shopName: url.endsWith("1") ? "Rival one" : "Rival two",
		url,
		title: "Shrimp hotel",
		priceYen,
		imageUrls: [],
		takenAt: new Date(takenAt),
		note: undefined,
		savedBy: "moss",
	})

describe("groupByCompetitor", () => {
	it("makes one history of each address, newest snapshot first", () => {
		const groups = groupByCompetitor([
			snapshot("https://shop/1", 1500, "2026-11-01T00:00:00Z"),
			snapshot("https://shop/2", 900, "2026-11-20T00:00:00Z"),
			snapshot("https://shop/1", 1400, "2026-12-01T00:00:00Z"),
		])

		expect(groups.map((group) => group.url)).toEqual(["https://shop/1", "https://shop/2"])
		expect(groups[0]?.history.map((entry) => entry.priceYen)).toEqual([1400, 1500])
	})

	it("is empty without snapshots", () => {
		expect(groupByCompetitor([])).toEqual([])
	})
})

describe("priceChange", () => {
	const history = [
		snapshot("https://shop/1", 1400, "2026-12-01T00:00:00Z"),
		snapshot("https://shop/1", 1500, "2026-11-01T00:00:00Z"),
	]

	it("gives the change since the snapshot before", () => {
		expect(priceChange(history, 0)).toBe(-100)
	})

	it("gives nothing for the first snapshot", () => {
		expect(priceChange(history, 1)).toBeUndefined()
	})
})

describe("imageUrlsOf", () => {
	it("splits pasted addresses on any whitespace and drops blanks", () => {
		expect(imageUrlsOf("https://a/1.jpg\n\n https://a/2.jpg  https://a/3.jpg\n")).toEqual([
			"https://a/1.jpg",
			"https://a/2.jpg",
			"https://a/3.jpg",
		])
		expect(imageUrlsOf("  \n")).toEqual([])
	})
})
