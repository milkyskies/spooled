import { describe, expect, it } from "vitest"
import { costEach, filterRows, lowestPrice, productRows } from "@/features/products/product-rows"
import { Design } from "@/models/design"
import { CostEstimate, DesignCosts, ListingCost, ProductCosts } from "@/models/design-costs"
import { Product } from "@/models/product"

const design = new Design({
	id: "design-1",
	slug: "planter",
	name: "Hex planter",
	status: "selling",
	openTaskCount: 0,
	firstOpenTask: undefined,
	notes: undefined,
	pictureUpdatedAt: undefined,
})

const product = (id: string, name: string, status: "active" | "retired" = "active") =>
	new Product({
		id,
		designId: "design-1",
		sku: id.toUpperCase(),
		name,
		variant: undefined,
		status,
		stockTarget: undefined,
	})

const estimate = (costYen: number | undefined) =>
	new CostEstimate({ costYen, gaps: [], neverBought: [], electricityIncluded: true })

const listing = (platformKey: "creema" | "mercari", priceYen: number, status: "live" | "draft") =>
	new ListingCost({
		listingId: `${platformKey}-${priceYen}`,
		platformKey,
		status,
		priceYen,
		feeYen: undefined,
		packagingYen: undefined,
		unitCostYen: undefined,
		unitCostBasis: undefined,
		leftYen: undefined,
		gaps: [],
	})

const costs = (productId: string, fields: Partial<ConstructorParameters<typeof ProductCosts>[0]>) =>
	new ProductCosts({
		productId,
		sku: productId.toUpperCase(),
		name: productId,
		active: true,
		stock: 0,
		estimatedUnitCost: estimate(300),
		itemsProduced: 0,
		actualUnitCostYen: undefined,
		listings: [],
		...fields,
	})

const designCosts = (products: ReadonlyArray<ProductCosts>) =>
	new DesignCosts({
		designSlug: "planter",
		plates: [],
		allPlatesOnce: estimate(300),
		products,
		printCount: 0,
		spentYen: undefined,
		spentByPurpose: [],
		printsMissingRecords: 0,
	})

describe("productRows", () => {
	it("joins each product to its design, stock and costs, retired last", () => {
		const rows = productRows(
			[product("b", "Retired planter", "retired"), product("a", "Planter")],
			[design],
			[designCosts([costs("a", { listings: [listing("creema", 3480, "live")] })])],
			new Map([["a", 3]]),
		)

		expect(
			rows.map((row) => [row.product.id, row.design?.name, row.stock, row.costs?.productId]),
		).toEqual([
			["a", "Hex planter", 3, "a"],
			["b", "Hex planter", undefined, undefined],
		])
	})
})

describe("filterRows", () => {
	const rows = productRows(
		[product("a", "Planter"), product("b", "Coaster", "retired")],
		[design],
		[designCosts([costs("a", { listings: [listing("mercari", 900, "live")] })])],
		new Map(),
	)

	it("shows active products unless asked otherwise", () => {
		expect(filterRows(rows, {}).map((row) => row.product.id)).toEqual(["a"])
		expect(filterRows(rows, { status: "all" }).map((row) => row.product.id)).toEqual(["a", "b"])
	})

	it("narrows by shop and by words in the name, SKU or design", () => {
		expect(
			filterRows(rows, { status: "all", shop: "mercari" }).map((row) => row.product.id),
		).toEqual(["a"])
		expect(
			filterRows(rows, { status: "all", find: "hex coaster" }).map((row) => row.product.id),
		).toEqual(["b"])
	})
})

describe("costEach", () => {
	it("prefers the actual cost and marks an estimate", () => {
		expect(costEach(costs("a", { actualUnitCostYen: 280 }))).toEqual({ yen: 280, estimated: false })
		expect(costEach(costs("a", {}))).toEqual({ yen: 300, estimated: true })
		expect(costEach(costs("a", { estimatedUnitCost: estimate(undefined) }))).toBeUndefined()
	})
})

describe("lowestPrice", () => {
	it("takes the lowest live price, or a waiting one when nothing is live", () => {
		expect(
			lowestPrice(
				costs("a", {
					listings: [listing("creema", 3480, "live"), listing("mercari", 3000, "draft")],
				}),
			),
		).toEqual({ yen: 3480, live: true })
		expect(lowestPrice(costs("a", { listings: [listing("mercari", 3000, "draft")] }))).toEqual({
			yen: 3000,
			live: false,
		})
		expect(lowestPrice(costs("a", {}))).toBeUndefined()
	})
})
