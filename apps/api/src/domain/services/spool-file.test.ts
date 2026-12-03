import { Option, Result } from "effect"
import { describe, expect, it } from "vitest"
import { FilamentId } from "../models/filament"
import { ListedSpool, SpoolId } from "../models/spool"
import { CalendarDate, FilamentKey, Grams, PositiveGrams, Yen } from "../models/values"
import { maxImportRows, planImport, readSpoolFile, spoolsCsv } from "./spool-file"

const uuid = (suffix: string) => `00000000-0000-4000-8000-0000000000${suffix}`

const spool = (
	suffix: string,
	fields: Partial<ConstructorParameters<typeof ListedSpool>[0]> = {},
) =>
	new ListedSpool({
		id: SpoolId.make(uuid(suffix)),
		filamentId: FilamentId.make(uuid("f1")),
		filamentKey: FilamentKey.make("jade"),
		shop: "Amazon",
		purchasedOn: CalendarDate.make("2026-10-01"),
		priceYen: Yen.make(2000),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(640),
		status: "open",
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})

const known = (existing: ReadonlyArray<ListedSpool> = []) => ({
	existing,
	filamentIds: new Map([["jade", FilamentId.make(uuid("f1"))]]),
})

const header = "filamentKey,shop,purchasedOn,priceYen,netGrams"

const plan = (text: string, existing: ReadonlyArray<ListedSpool> = []) => {
	const read = readSpoolFile(text)

	// biome-ignore lint/plugin: a thrown error is how a test helper fails the test.
	if (Result.isFailure(read)) throw new Error(read.failure.reason)

	return planImport(read.success.cells, read.success.unknownColumns, known(existing))
}

const outcomes = (text: string, existing: ReadonlyArray<ListedSpool> = []) =>
	plan(text, existing).preview.rows.map((row) => row.outcome)

describe("spoolsCsv", () => {
	it("starts with a byte order mark and one row per spool", () => {
		const csv = spoolsCsv([{ spool: spool("01"), filamentName: "Jade" }])

		expect(csv.startsWith("﻿id,filamentKey,filamentName")).toBe(true)
		expect(csv.split("\r\n")).toHaveLength(3)
	})

	it("quotes commas and line breaks and keeps Japanese names", () => {
		const csv = spoolsCsv([
			{ spool: spool("01", { notes: Option.some("a, b\nc") }), filamentName: "翡翠 PLA" },
		])
		const read = readSpoolFile(csv.replace(/^﻿/u, ""))

		expect(csv).toContain("翡翠 PLA")
		expect(Result.isSuccess(read) && read.success.cells[0]?.notes).toBe("a, b\nc")
	})

	it("marks a note that starts with an equals sign as text, and import undoes the mark", () => {
		const csv = spoolsCsv([
			{ spool: spool("01", { notes: Option.some("=1+1") }), filamentName: "Jade" },
		])

		expect(csv).toContain("'=1+1")
	})
})

describe("readSpoolFile", () => {
	it("names the columns that are missing", () => {
		const read = readSpoolFile("filamentKey,shop\njade,Amazon\n")

		expect(Result.isFailure(read) && read.failure.reason).toContain(
			"purchasedOn, priceYen, netGrams",
		)
	})

	it("refuses an empty file", () => {
		expect(Result.isFailure(readSpoolFile(""))).toBe(true)
	})

	it("refuses more rows than the limit and names the limit", () => {
		const rows = Array.from({ length: maxImportRows + 1 }, () => "jade,Amazon,2026-11-01,2000,1000")
		const read = readSpoolFile([header, ...rows].join("\n"))

		expect(Result.isFailure(read) && read.failure.reason).toContain(String(maxImportRows))
	})

	it("reads semicolons between fields", () => {
		const read = readSpoolFile(
			"filamentKey;shop;purchasedOn;priceYen;netGrams\njade;Amazon;2026-11-01;2000;1000\n",
		)

		expect(Result.isSuccess(read) && read.success.cells[0]?.shop).toBe("Amazon")
	})

	it("lists a column import does not know", () => {
		const read = readSpoolFile(`${header},colour\njade,Amazon,2026-11-01,2000,1000,green\n`)

		expect(Result.isSuccess(read) && read.success.unknownColumns).toEqual(["colour"])
	})
})

describe("planImport", () => {
	it("makes a row with no id a ready purchase", () => {
		expect(outcomes(`${header}\njade,Amazon,2026-11-01,2000,1000\n`)).toEqual(["ready"])
	})

	it("never creates a filament", () => {
		const { preview } = plan(`${header}\nteal,Amazon,2026-11-01,2000,1000\n`)

		expect(preview.rows[0]?.outcome).toBe("error")
		expect(Option.getOrElse(preview.rows[0]?.reason ?? Option.none(), () => "")).toContain("teal")
	})

	it("flags each bad cell as an error for that row only", () => {
		const text = [
			header,
			"jade,Amazon,2026-11-01,-5,1000",
			"jade,Amazon,2026-11-01,abc,1000",
			"jade,Amazon,2026-11-01,2000,0",
			"jade,Amazon,2026-02-30,2000,1000",
			"jade,Amazon,2026-11-01,2000,1000",
			"jade,,2026-11-01,2000,1000",
		].join("\n")

		expect(outcomes(text)).toEqual(["error", "error", "error", "error", "ready", "error"])
	})

	it("refuses remaining grams above the net grams", () => {
		expect(outcomes(`${header},remainingGrams\njade,Amazon,2026-11-01,2000,1000,1200\n`)).toEqual([
			"error",
		])
	})

	it("skips a row whose id exists and changes nothing, even when the grams differ", () => {
		const text = `id,${header},remainingGrams\n${uuid("01")},jade,Amazon,2026-10-01,2000,1000,100\n`
		const { preview, additions } = plan(text, [spool("01")])

		expect(preview.rows[0]?.outcome).toBe("skipped")
		expect(Option.getOrElse(preview.rows[0]?.reason ?? Option.none(), () => "")).toContain("640 g")
		expect(additions).toEqual([])
	})

	it("skips the second row with the same id in the file", () => {
		const row = `${uuid("02")},jade,Amazon,2026-11-01,2000,1000`

		expect(outcomes(`id,${header}\n${row}\n${row}\n`)).toEqual(["ready", "skipped"])
	})

	it("refuses an id that is not a spool id", () => {
		expect(outcomes(`id,${header}\nnope,jade,Amazon,2026-11-01,2000,1000\n`)).toEqual(["error"])
	})

	it("warns when a row with no id repeats a spool that exists, and still lists it ready", () => {
		const { preview } = plan(`${header}\njade,Amazon,2026-10-01,2000,1000\n`, [spool("01")])

		expect(preview.rows[0]).toMatchObject({ outcome: "ready", possibleDuplicate: true })
	})

	it("does not warn about two identical rows from one order", () => {
		const row = "jade,Amazon,2026-11-01,2000,1000"
		const { preview } = plan(`${header}\n${row}\n${row}\n`)

		expect(preview.rows.map((one) => one.possibleDuplicate)).toEqual([false, false])
	})

	it("numbers lines from the header as line 1", () => {
		expect(plan(`${header}\njade,Amazon,2026-11-01,2000,1000\n`).preview.rows[0]?.line).toBe(2)
	})

	it("reads back a note that the export marked as text", () => {
		const csv = spoolsCsv([
			{ spool: spool("01", { notes: Option.some("=1+1") }), filamentName: "Jade" },
		])
		const { additions } = plan(csv, [])

		expect(additions[0]?.spool.notes).toEqual(Option.some("=1+1"))
	})

	it("round-trips an export into an empty shelf with the same ids and grams", () => {
		const spools = [
			spool("01"),
			spool("02", { status: "sealed", remainingGrams: Grams.make(1000) }),
		]
		const { additions } = plan(
			spoolsCsv(spools.map((one) => ({ spool: one, filamentName: "Jade" }))),
		)

		expect(
			additions.map((one) => [one.spool.id, one.spool.remainingGrams, one.spool.status]),
		).toEqual([
			[Option.some(spools[0]?.id), Option.some(640), Option.some("open")],
			[Option.some(spools[1]?.id), Option.some(1000), Option.some("sealed")],
		])
	})
})
