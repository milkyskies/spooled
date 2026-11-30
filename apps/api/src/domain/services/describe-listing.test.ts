import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { type DesignSize, SizeKey } from "../models/design-size"
import { ListingId, ListingRecord } from "../models/listing"
import { ListingFileId, type ListingImage, ListingImageId } from "../models/listing-image"
import { PlatformId, type PlatformRuleRecord } from "../models/platform"
import type { ShopRuleKey } from "../models/platform-rules"
import { ProductId } from "../models/product"
import { Sku, Slug, Yen } from "../models/values"
import { describeListing, rulesOf, shopTextOf } from "./describe-listing"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const minne = PlatformId.make(uuid("c1"))

const draft = new ListingRecord({
	id: ListingId.make(uuid("e1")),
	productId: ProductId.make(uuid("a1")),
	productSku: Sku.make("HOTEL"),
	productName: "シュリンプホテル",
	productVariant: Option.none(),
	designId: DesignId.make(uuid("a0")),
	designSlug: Slug.make("shrimp-hotel"),
	platformId: minne,
	platformKey: "minne",
	platformName: "minne",
	priceYen: Yen.make(3480),
	url: Option.none(),
	status: "draft",
	startedOn: Option.none(),
	endedOn: Option.none(),
	shipWithinDays: Option.none(),
	title: Option.none(),
	description: Option.none(),
	tags: [],
	category: Option.none(),
	material: Option.none(),
	colour: Option.none(),
	dispatchNote: Option.none(),
	shopText: Option.none(),
	shopTextAt: Option.none(),
	prices: [],
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const listing = (changes: Partial<typeof ListingRecord.Type>) =>
	new ListingRecord({ ...draft, ...changes })

const width = (value: number): DesignSize => ({
	key: SizeKey.make("widthCm"),
	value,
	unit: "cm",
	updatedAt: new Date(0),
})

const image = (digit: number, made: boolean): ListingImage => ({
	id: ListingImageId.make(uuid(`f${digit}`)),
	job: "Hero",
	kind: "render",
	note: Option.none(),
	file: made
		? Option.some({
				id: ListingFileId.make(uuid("d1")),
				contentType: "image/png",
				byteCount: 10,
			})
		: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const rule = (key: ShopRuleKey, limit: number): PlatformRuleRecord => ({
	platformId: minne,
	rule: key,
	limit,
	source: "help page",
})

const describeWith = (
	changes: Partial<typeof ListingRecord.Type>,
	books: {
		readonly rules?: ReadonlyArray<PlatformRuleRecord>
		readonly sizes?: ReadonlyArray<DesignSize>
		readonly images?: ReadonlyArray<ListingImage>
	} = {},
) =>
	describeListing(listing(changes), {
		rules: rulesOf(minne, books.rules ?? []),
		sizes: books.sizes ?? [],
		images: books.images ?? [],
	})

const blocking = (detail: ReturnType<typeof describeWith>) =>
	detail.findings.filter((finding) => finding.blocksLive).map((finding) => finding.rule)

describe("rulesOf", () => {
	it("reads only the platform's own rules and leaves the others unset", () => {
		const rules = rulesOf(minne, [
			rule("titleMax", 50),
			{ ...rule("tagMax", 10), platformId: PlatformId.make(uuid("c2")) },
		])

		expect(rules.titleMax).toEqual(Option.some({ limit: 50, source: "help page" }))
		expect(rules.tagMax).toEqual(Option.none())
	})
})

describe("describeListing", () => {
	it("accepts a listing at each rule and refuses one past it", () => {
		const cases = [
			{
				rule: "titleMax",
				at: { title: Option.some("あ".repeat(3)) },
				past: { title: Option.some("あ".repeat(4)) },
			},
			{
				rule: "descriptionMax",
				at: { description: Option.some("🦐\n三") },
				past: { description: Option.some("🦐\n三四") },
			},
			{ rule: "tagMax", at: { tags: ["a", "b", "c"] }, past: { tags: ["a", "b", "c", "d"] } },
		] as const

		for (const { rule: key, at, past } of cases) {
			expect(blocking(describeWith(at, { rules: [rule(key, 3)] }))).toEqual([])
			expect(blocking(describeWith(past, { rules: [rule(key, 3)] }))).toEqual([key])
		}
	})

	it("counts every image against the rule, made or not", () => {
		const images = [image(1, true), image(2, false)]

		expect(blocking(describeWith({}, { rules: [rule("imageMax", 2)], images }))).toEqual([])
		expect(blocking(describeWith({}, { rules: [rule("imageMax", 1)], images }))).toEqual([
			"imageMax",
		])
		expect(describeWith({}, { images }).counts).toMatchObject({ images: 2, imagesMade: 1 })
	})

	it("names the field, the number, the rule and its source", () => {
		const detail = describeWith(
			{ title: Option.some("四文字だ") },
			{ rules: [rule("titleMax", 3)] },
		)

		expect(detail.findings).toEqual([
			{
				field: "title",
				rule: "titleMax",
				count: Option.some(4),
				limit: Option.some(3),
				message: "The title has 4 characters, and minne allows 3 (help page).",
				blocksLive: true,
			},
		])
	})

	it("tells which part of a long title shows first without refusing it", () => {
		const detail = describeWith(
			{ title: Option.some("シュリンプホテル｜エビの隠れ家 積み石") },
			{ rules: [rule("titleShownFirst", 15)] },
		)

		expect(blocking(detail)).toEqual([])
		expect(detail.findings.map((finding) => finding.message)).toEqual([
			"minne first shows only 15 characters of the title: 「シュリンプホテル｜エビの隠れ家」 (help page).",
		])
	})

	it("counts the filled text and refuses an unknown key", () => {
		const detail = describeWith(
			{ title: Option.some("幅{widthCm}"), description: Option.some("高さ{heightCm}") },
			{ sizes: [width(12.5)], rules: [rule("titleMax", 5)] },
		)

		expect(detail.filled).toEqual({
			title: Option.some("幅12.5"),
			description: Option.some("高さ{heightCm}"),
		})
		expect(detail.title).toEqual(Option.some("幅{widthCm}"))
		expect(detail.counts.title).toBe(5)
		expect(blocking(detail)).toEqual(["sizeKey"])
	})

	it("marks a live listing whose filled text differs from what the shop was given", () => {
		const changes = { status: "live", title: Option.some("幅{widthCm}"), tags: ["a"] } as const
		const shopText = Option.some(shopTextOf(listing(changes), [width(12.5)]))

		expect(describeWith({ ...changes, shopText }, { sizes: [width(12.5)] }).outOfDate).toBe(false)
		expect(describeWith({ ...changes, shopText }, { sizes: [width(13)] }).outOfDateFields).toEqual([
			"title",
		])
		expect(
			describeWith({ ...changes, shopText, tags: ["b"] }, { sizes: [width(12.5)] }).outOfDateFields,
		).toEqual(["tags"])
		expect(
			describeWith({ ...changes, shopText, status: "paused" }, { sizes: [width(13)] }).outOfDate,
		).toBe(false)
	})

	it("takes a live listing without texts as up to date until one is written", () => {
		expect(describeWith({ status: "live" }).outOfDate).toBe(false)
		expect(describeWith({ status: "live", colour: Option.some("白") }).outOfDateFields).toEqual([
			"colour",
		])
	})
})
