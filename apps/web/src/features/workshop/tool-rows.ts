import {
	fitsLabels,
	isRefusedOnX2d,
	linkedCodeText,
	linkedSerialText,
	nozzleFacts,
	positionLabels,
} from "@/features/shared/printer-setup"
import type { Bed } from "@/models/bed"
import type { Fitted, FittedPosition } from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"
import type { WorkshopItem } from "@/models/workshop-item"
import type { PartKind } from "@/services/api/fitted/use-update-part"

export type ToolKind = "equipment" | "tool" | "supply" | "nozzle" | "bed"

export const toolKinds: ReadonlyArray<ToolKind> = ["equipment", "tool", "supply", "nozzle", "bed"]

export const kindLabels: Record<ToolKind, string> = {
	equipment: "Equipment",
	tool: "Tool",
	supply: "Supply",
	nozzle: "Nozzle",
	bed: "Build plate",
}

export const kindGroupLabels: Record<ToolKind, string> = {
	equipment: "Equipment",
	tool: "Tools",
	supply: "Supplies",
	nozzle: "Nozzles",
	bed: "Build plates",
}

interface ToolRowFields {
	readonly id: string
	readonly kind: ToolKind
	readonly name: string
	readonly place: string | undefined
	readonly facts: string | undefined
	readonly notes: ReadonlyArray<string>
	readonly retired: boolean
}

export type ToolRow =
	| (ToolRowFields & { readonly source: "item"; readonly item: WorkshopItem })
	| (ToolRowFields & {
			readonly source: "part"
			readonly part: PartKind
			readonly partKey: string
	  })

const placeOf = (part: Nozzle | Bed, position: FittedPosition | undefined) => {
	if (part.retired) return "Retired"

	return position && `On the printer, ${positionLabels[position].toLowerCase()}`
}

const nozzlePosition = (fitted: Fitted, key: string): FittedPosition | undefined =>
	[fitted.leftNozzle, fitted.rightNozzle].find((side) => side.nozzle?.key === key)?.position

const present = (notes: ReadonlyArray<string | false | undefined>) =>
	notes.filter((note) => typeof note === "string")

// A part's id carries its kind, because a nozzle and a build plate may share a key.
export const partRowId = (part: PartKind, key: string) => `${part}:${key}`

const itemRow = (item: WorkshopItem): ToolRow => ({
	source: "item",
	item,
	id: item.id,
	kind: item.kind,
	name: item.name,
	place: item.place,
	facts: undefined,
	notes: present([item.note]),
	retired: false,
})

const nozzleRow = (nozzle: Nozzle, fitted: Fitted): ToolRow => ({
	source: "part",
	part: "nozzle",
	partKey: nozzle.key,
	id: partRowId("nozzle", nozzle.key),
	kind: "nozzle",
	name: nozzle.name,
	place: placeOf(nozzle, nozzlePosition(fitted, nozzle.key)),
	facts: nozzleFacts(nozzle),
	notes: present([
		fitsLabels[nozzle.fits],
		nozzle.serial && linkedSerialText(nozzle.serial),
		nozzle.notes,
	]),
	retired: nozzle.retired,
})

const bedRow = (bed: Bed, fitted: Fitted): ToolRow => ({
	source: "part",
	part: "bed",
	partKey: bed.key,
	id: partRowId("bed", bed.key),
	kind: "bed",
	name: bed.name,
	place: placeOf(bed, fitted.bed.bed?.key === bed.key ? "bed" : undefined),
	facts: bed.bedType,
	notes: present([
		isRefusedOnX2d(bed.bedType) && "Bambu Studio refuses this type on the X2D.",
		bed.reportedId && linkedCodeText(bed.reportedId),
		bed.notes,
	]),
	retired: bed.retired,
})

const retiredLast = (rows: ReadonlyArray<ToolRow>) =>
	rows.toSorted((one, other) => Number(one.retired) - Number(other.retired))

// Rows keep the order each list arrived in, kind by kind, with retired parts after the parts still in use.
export const toolRows = (
	items: ReadonlyArray<WorkshopItem>,
	nozzles: ReadonlyArray<Nozzle>,
	beds: ReadonlyArray<Bed>,
	fitted: Fitted,
): ReadonlyArray<ToolRow> => [
	...toolKinds
		.filter((kind) => kind !== "nozzle" && kind !== "bed")
		.flatMap((kind) => items.filter((item) => item.kind === kind).map(itemRow)),
	...retiredLast(nozzles.map((nozzle) => nozzleRow(nozzle, fitted))),
	...retiredLast(beds.map((bed) => bedRow(bed, fitted))),
]

export interface ToolFilter {
	readonly text: string
	readonly kind: ToolKind | undefined
	readonly shopping: boolean
}

const matchesText = (row: ToolRow, words: ReadonlyArray<string>) => {
	const haystack = [row.name, kindLabels[row.kind], row.place, row.facts, ...row.notes]
		.filter((part) => part !== undefined)
		.join(" ")
		.toLowerCase()

	return words.every((word) => haystack.includes(word))
}

const needsBuying = (row: ToolRow) =>
	row.source === "item" && (row.item.level === "low" || row.item.level === "out")

export const filterTools = (
	rows: ReadonlyArray<ToolRow>,
	filter: ToolFilter,
): ReadonlyArray<ToolRow> => {
	const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean)

	return rows.filter(
		(row) =>
			(filter.kind === undefined || row.kind === filter.kind) &&
			(!filter.shopping || needsBuying(row)) &&
			matchesText(row, words),
	)
}
