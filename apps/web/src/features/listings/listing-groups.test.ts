import { describe, expect, it } from "vitest"
import { groupByProduct } from "@/features/listings/listing-groups"
import { Listing, type ListingStatus } from "@/models/listing"

const listing = (id: string, product: string, status: ListingStatus) =>
	new Listing({
		id,
		designSlug: "coaster",
		productId: product,
		productSku: product.toUpperCase(),
		productName: product,
		productVariant: undefined,
		shopName: "minne",
		status,
		priceYen: 1000,
		url: undefined,
		title: undefined,
		description: undefined,
		tags: [],
		category: undefined,
		material: undefined,
		colour: undefined,
		dispatchNote: undefined,
		filled: { title: undefined, description: undefined },
		images: [],
		counts: { title: 0, description: 0, tags: 0, images: 0, imagesMade: 0 },
		rules: {
			titleMax: null,
			titleShownFirst: null,
			tagMax: null,
			descriptionMax: null,
			imageMax: null,
		},
		sizes: [],
		findings: [],
		outOfDateFields: [],
		updatedAt: new Date("2026-12-01T00:00:00Z"),
	})

describe("groupByProduct", () => {
	it("keeps a product's shops together, live first, and products that only ended last", () => {
		const groups = groupByProduct([
			listing("1", "a", "ended"),
			listing("2", "b", "draft"),
			listing("3", "b", "live"),
		])

		expect(groups.map((group) => [group.sku, group.listings.map((entry) => entry.id)])).toEqual([
			["B", ["3", "2"]],
			["A", ["1"]],
		])
	})
})

describe("isEmpty", () => {
	it("is true until a text, a tag or an image is there", () => {
		const empty = listing("1", "a", "draft")

		expect(empty.isEmpty).toBe(true)
		expect(new Listing({ ...empty, tags: ["エビ"] }).isEmpty).toBe(false)
		expect(new Listing({ ...empty, colour: "白" }).isEmpty).toBe(false)
	})
})
