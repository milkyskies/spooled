// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { designPictures } from "@/features/designs/design-pictures"
import { Listing, ListingImage } from "@/models/listing"
import type { DesignRenderEncoded } from "@/services/api/_generated/spooled"

const render = (id: string, caption: string | null): DesignRenderEncoded => ({
	id,
	caption,
	contentType: "image/png",
	byteCount: 10,
	createdAt: "2026-12-22T00:00:00.000Z",
})

const image = (id: string, job: string, made: boolean) =>
	new ListingImage({
		id,
		job,
		kind: "photo",
		note: undefined,
		file: made ? { id: `file-${id}`, contentType: "image/jpeg", byteCount: 5 } : undefined,
	})

const listing = (designSlug: string, shopName: string, images: ReadonlyArray<ListingImage>) =>
	new Listing({
		id: `listing-${shopName}`,
		designSlug,
		productId: "product",
		productSku: "SHRIMP-S",
		productName: "Shrimp hotel",
		productVariant: undefined,
		shopName,
		status: "live",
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
		images,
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

describe("designPictures", () => {
	const listings = [
		listing("shrimp-hotel", "minne", [image("a", "Hero", true), image("b", "Size", true)]),
		listing("shrimp-hotel", "creema", [image("c", "Hero", false), image("d", "Detail", true)]),
		listing("other-design", "minne", [image("e", "Hero", true)]),
	]

	it("lists the renders first, then the images of the design's listings, tagged by shop and position", () => {
		const pictures = designPictures(
			"shrimp-hotel",
			[render("r1", "Front view"), render("r2", null)],
			listings,
		)

		expect(pictures.map((picture) => [picture.label, picture.tag])).toEqual([
			["Front view", "Render #1"],
			["Render", "Render #2"],
			["Hero", "minne #1"],
			["Size", "minne #2"],
			["Detail", "creema #2"],
		])
	})

	it("names the saved files so they sort in order", () => {
		const pictures = designPictures("shrimp-hotel", [render("r1", null)], listings)

		expect(pictures[0]?.fileName).toBe("shrimp-hotel-render-1.png")
		expect(pictures[2]?.fileName).toBe("01-SHRIMP-S-Hero.jpg")
	})
})
