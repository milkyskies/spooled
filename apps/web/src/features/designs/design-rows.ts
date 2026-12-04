import { arrangeDesigns, boardOrder } from "@/features/designs/design-groups"
import type { DesignsSearch } from "@/features/designs/designs-search"
import type { Design } from "@/models/design"
import type { DesignCosts } from "@/models/design-costs"
import type { Plate } from "@/models/plate"
import type { PrintJob } from "@/models/print-job"

export interface DesignRow {
	readonly design: Design
	readonly costs: DesignCosts | undefined
	readonly plateCount: number
	readonly lastPrintedAt: Date | undefined
}

const lowest = (amounts: ReadonlyArray<number | undefined>) => {
	const known = amounts.filter((amount) => amount !== undefined)

	return known.length === 0 ? undefined : Math.min(...known)
}

export const estimateYen = (costs: DesignCosts | undefined) => {
	if (!costs) return undefined

	const products = costs.activeProducts

	if (products.length === 0) return costs.allPlatesOnce.costYen

	return lowest(products.map((product) => product.estimatedUnitCost.costYen))
}

export const priceYen = (costs: DesignCosts | undefined) => {
	const listings = costs?.activeProducts.flatMap((product) => product.listings) ?? []
	const live = listings.filter((listing) => listing.status === "live")
	const shown = live.length > 0 ? live : listings.filter((listing) => listing.status !== "ended")

	return lowest(shown.map((listing) => listing.priceYen))
}

export const stockCount = (costs: DesignCosts | undefined) => {
	const products = costs?.activeProducts ?? []

	if (products.length === 0) return undefined

	return products.reduce((total, product) => total + product.stock, 0)
}

export const statusRank = (design: Design) => boardOrder.indexOf(design.status)

const lastPrintBySlug = (prints: ReadonlyArray<PrintJob>) => {
	const latest = new Map<string, Date>()

	for (const print of prints) {
		if (print.designSlug === undefined) continue

		const known = latest.get(print.designSlug)

		if (!known || print.startedAt > known) latest.set(print.designSlug, print.startedAt)
	}

	return latest
}

export const designRows = (
	designs: ReadonlyArray<Design>,
	costs: ReadonlyArray<DesignCosts>,
	plates: ReadonlyArray<Plate>,
	prints: ReadonlyArray<PrintJob>,
): ReadonlyArray<DesignRow> => {
	const arranged = arrangeDesigns(designs)
	const lastPrinted = lastPrintBySlug(prints)

	return [...arranged.current, ...arranged.retired].map((design) => ({
		design,
		costs: costs.find((entry) => entry.designSlug === design.slug),
		plateCount: plates.filter((plate) => plate.designSlug === design.slug).length,
		lastPrintedAt: lastPrinted.get(design.slug),
	}))
}

const matchesStatus = (design: Design, status: DesignsSearch["status"]) => {
	if (status === "all") return true
	if (status === undefined) return design.status !== "retired"

	return design.status === status
}

const matchesFind = (row: DesignRow, find: string | undefined) => {
	if (find === undefined) return true

	const wanted = find.trim().toLowerCase()
	const design = row.design

	return [design.name, design.slug, design.firstOpenTask ?? "", design.notes ?? ""].some((text) =>
		text.toLowerCase().includes(wanted),
	)
}

export const filterRows = (rows: ReadonlyArray<DesignRow>, search: DesignsSearch) =>
	rows.filter(
		(row) =>
			matchesStatus(row.design, search.status) &&
			matchesFind(row, search.find) &&
			(!search.openTasks || row.design.openTaskCount > 0),
	)
