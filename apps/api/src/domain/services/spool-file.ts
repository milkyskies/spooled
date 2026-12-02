import { Option, Result, Schema } from "effect"
import Papa from "papaparse"
import type { FilamentId } from "../models/filament"
import { type ListedSpool, SpoolId, SpoolStatus } from "../models/spool"
import {
	type ImportOutcome,
	SpoolFileInvalid,
	SpoolImportPreview,
	SpoolImportRow,
} from "../models/spool-file"
import { CalendarDate, Grams, Name, PositiveGrams, Yen } from "../models/values"

export const maxImportRows = 500

export const exportColumns = [
	"id",
	"filamentKey",
	"filamentName",
	"shop",
	"purchasedOn",
	"priceYen",
	"netGrams",
	"remainingGrams",
	"status",
	"notes",
] as const

const requiredColumns = ["filamentKey", "shop", "purchasedOn", "priceYen", "netGrams"] as const

const knownColumns: ReadonlyArray<string> = exportColumns

const byteOrderMark = "﻿"

// The byte order mark lets Japanese Excel read the file as UTF-8. Papa marks a cell that starts with =, +, - or @ as text so it cannot run as a formula.
export const spoolsCsv = (
	spools: ReadonlyArray<{ readonly spool: ListedSpool; readonly filamentName: string }>,
): string =>
	byteOrderMark +
	Papa.unparse(
		{
			fields: [...exportColumns],
			data: spools.map(({ spool, filamentName }) => [
				spool.id,
				spool.filamentKey,
				filamentName,
				spool.shop,
				spool.purchasedOn,
				spool.priceYen,
				spool.netGrams,
				spool.remainingGrams,
				spool.status,
				Option.getOrElse(spool.notes, () => ""),
			]),
		},
		{ newline: "\r\n", escapeFormulae: true },
	) +
	"\r\n"

const formulaGuard = /^'(?=[=+\-@\t\r])/u

// Undoes the mark that the export puts before a cell that looks like a formula.
const unmarked = (cell: string) => cell.replace(formulaGuard, "")

export interface ImportedSpool {
	readonly id: Option.Option<SpoolId>
	readonly filamentId: FilamentId
	readonly filamentKey: string
	readonly shop: typeof Name.Type
	readonly purchasedOn: CalendarDate
	readonly priceYen: Yen
	readonly netGrams: typeof PositiveGrams.Type
	readonly remainingGrams: Option.Option<Grams>
	readonly status: Option.Option<SpoolStatus>
	readonly notes: Option.Option<string>
}

export interface ImportPlan {
	readonly preview: SpoolImportPreview
	readonly additions: ReadonlyArray<{ readonly line: number; readonly spool: ImportedSpool }>
}

type Cells = Readonly<Record<string, string | undefined>>

export const readSpoolFile = (
	text: string,
): Result.Result<
	{ readonly cells: ReadonlyArray<Cells>; readonly unknownColumns: ReadonlyArray<string> },
	SpoolFileInvalid
> => {
	const parsed = Papa.parse<Cells>(text.replace(/^﻿/u, ""), {
		header: true,
		skipEmptyLines: "greedy",
		transformHeader: (header) => header.trim(),
	})
	const columns = parsed.meta.fields ?? []
	const missing = requiredColumns.filter((column) => !columns.includes(column))

	if (columns.length === 0) {
		return Result.fail(
			new SpoolFileInvalid({
				reason: "The file is empty, or it is not readable text. Save it as CSV UTF-8.",
			}),
		)
	}

	if (missing.length > 0) {
		return Result.fail(
			new SpoolFileInvalid({ reason: `The header lacks these columns: ${missing.join(", ")}.` }),
		)
	}

	if (parsed.data.length > maxImportRows) {
		return Result.fail(
			new SpoolFileInvalid({
				reason: `The file has ${parsed.data.length} rows. Import takes at most ${maxImportRows}.`,
			}),
		)
	}

	return Result.succeed({
		cells: parsed.data,
		unknownColumns: columns.filter((column) => !knownColumns.includes(column)),
	})
}

const isSpoolId = Schema.is(SpoolId)
const isName = Schema.is(Name)
const isDate = Schema.is(CalendarDate)
const isYen = Schema.is(Yen)
const isNetGrams = Schema.is(PositiveGrams)
const isGrams = Schema.is(Grams)
const isStatus = Schema.is(SpoolStatus)

const number = (text: string) => (text.trim() === "" ? Number.NaN : Number(text))

const gramsText = (grams: number) => `${grams} g`

interface Known {
	readonly existing: ReadonlyArray<ListedSpool>
	readonly filamentIds: ReadonlyMap<string, FilamentId>
}

// What the row says, or why it cannot be read. Only a row that can be read can be skipped as already recorded.
const readRow = (cells: Cells, known: Known): Result.Result<ImportedSpool, string> => {
	const text = (column: string) => unmarked((cells[column] ?? "").trim())
	const id = text("id")
	const remaining = text("remainingGrams")
	const status = text("status")

	if (id !== "" && !isSpoolId(id)) return Result.fail(`"${id}" is not a spool id.`)

	const filamentId = known.filamentIds.get(text("filamentKey"))

	if (filamentId === undefined) {
		return Result.fail(
			`No filament has the key "${text("filamentKey")}". Import never creates one.`,
		)
	}

	const shop = text("shop")
	const purchasedOn = text("purchasedOn")
	const priceYen = number(text("priceYen"))
	const netGrams = number(text("netGrams"))
	const remainingGrams = number(remaining)

	if (!isName(shop)) return Result.fail("The shop is empty.")

	if (!isDate(purchasedOn)) {
		return Result.fail(
			`"${purchasedOn}" is not a date. Write it as YYYY-MM-DD, such as 2026-11-29.`,
		)
	}

	if (!isYen(priceYen)) return Result.fail("The price must be whole yen, zero or more.")

	if (!isNetGrams(netGrams)) return Result.fail("The net grams must be more than zero.")

	if (remaining !== "" && !isGrams(remainingGrams)) {
		return Result.fail("The remaining grams must be a number, zero or more.")
	}

	if (remaining !== "" && remainingGrams > netGrams) {
		return Result.fail(
			`The remaining ${gramsText(remainingGrams)} is more than the net ${gramsText(netGrams)}.`,
		)
	}

	if (status !== "" && !isStatus(status)) {
		return Result.fail(`"${status}" is not a status. Use sealed, open or empty.`)
	}

	return Result.succeed({
		id: id === "" ? Option.none() : Option.some(SpoolId.make(id)),
		filamentId,
		filamentKey: text("filamentKey"),
		shop,
		purchasedOn,
		priceYen,
		netGrams,
		remainingGrams: remaining === "" ? Option.none() : Option.some(Grams.make(remainingGrams)),
		status: status === "" ? Option.none() : Option.some(SpoolStatus.make(status)),
		notes: text("notes") === "" ? Option.none() : Option.some(text("notes")),
	})
}

const repeatsPurchase = (spool: ImportedSpool, existing: ReadonlyArray<ListedSpool>) =>
	Option.isNone(spool.id) &&
	existing.some(
		(other) =>
			other.filamentKey === spool.filamentKey &&
			other.shop === spool.shop &&
			other.purchasedOn === spool.purchasedOn &&
			other.priceYen === spool.priceYen,
	)

const skippedReason = (spool: ImportedSpool, stored: ListedSpool | undefined) => {
	if (stored === undefined) return "The same id appears earlier in the file."

	const differs = Option.exists(spool.remainingGrams, (grams) => grams !== stored.remainingGrams)

	return differs
		? `Already recorded. The file says ${gramsText(Option.getOrElse(spool.remainingGrams, () => 0))} is left and the spool has ${gramsText(stored.remainingGrams)}. Import changes nothing on a spool that exists.`
		: "Already recorded."
}

export const planImport = (
	cells: ReadonlyArray<Cells>,
	unknownColumns: ReadonlyArray<string>,
	known: Known,
): ImportPlan => {
	const storedById = new Map(known.existing.map((spool) => [spool.id, spool]))
	const seenIds = new Set<string>()
	const additions: Array<{ line: number; spool: ImportedSpool }> = []

	const rows = cells.map((row, index) => {
		const line = index + 2
		const shown = {
			line,
			possibleDuplicate: false,
			filamentKey: row.filamentKey?.trim() ?? "",
			shop: row.shop?.trim() ?? "",
			purchasedOn: row.purchasedOn?.trim() ?? "",
			priceYen: row.priceYen?.trim() ?? "",
			netGrams: row.netGrams?.trim() ?? "",
		}
		const make = (outcome: ImportOutcome, reason: string | undefined, possibleDuplicate = false) =>
			new SpoolImportRow({
				...shown,
				outcome,
				reason: Option.fromUndefinedOr(reason),
				possibleDuplicate,
			})
		const read = readRow(row, known)

		if (Result.isFailure(read)) return make("error", read.failure)

		const spool = read.success

		if (Option.isSome(spool.id)) {
			const id = spool.id.value

			if (seenIds.has(id)) return make("skipped", skippedReason(spool, undefined))

			seenIds.add(id)

			const stored = storedById.get(id)

			if (stored !== undefined) return make("skipped", skippedReason(spool, stored))
		}

		additions.push({ line, spool })

		return make("ready", undefined, repeatsPurchase(spool, known.existing))
	})

	return { preview: new SpoolImportPreview({ rows, unknownColumns }), additions }
}
