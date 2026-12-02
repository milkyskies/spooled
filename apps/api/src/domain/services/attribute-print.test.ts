import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import type { FinishedPrint } from "../models/finished-print"
import type { PlateAtStart } from "../models/plate-at-start"
import { PrinterJobId } from "../models/print-job"
import { ListedPrinterSlot, type SlotAssignment, SlotName } from "../models/printer-slot"
import { SpoolId } from "../models/spool"
import { FilamentKey, Name, PositiveGrams } from "../models/values"
import { attributePrint } from "./attribute-print"
import { SliceUnavailable } from "./printer-files"

const black = FilamentKey.make("elegoo-petg-black")
const white = FilamentKey.make("elegoo-petg-white")
const red = FilamentKey.make("elegoo-petg-red")

const first = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c01")
const second = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c02")

const slot = (
	name: string,
	spool: Option.Option<{ readonly id: SpoolId; readonly key: FilamentKey }>,
	assignment: SlotAssignment = "manual",
) =>
	new ListedPrinterSlot({
		slot: SlotName.make(name),
		spoolId: Option.map(spool, ({ id }) => id),
		filamentKey: Option.map(spool, ({ key }) => key),
		reportedMaterial: Option.none(),
		reportedColourHex: Option.none(),
		reportedPresetId: Option.none(),
		reportedAt: Option.none(),
		emptySince: Option.none(),
		assignment,
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const holding = (name: string, id: SpoolId, key: FilamentKey) =>
	slot(name, Option.some({ id, key }))

const blackAndWhite = [holding("ams1-1", first, black), holding("ams1-2", second, white)]

const trusted = (
	...filaments: ReadonlyArray<readonly [FilamentKey, number]>
): Option.Option<PlateAtStart> => {
	const [head, ...tail] = filaments.map(([filamentKey, grams]) => ({
		filamentKey,
		grams: PositiveGrams.make(grams),
	}))

	if (head === undefined) throw new Error("a trusted plate lists a filament")

	return Option.some({
		_tag: "Trusted",
		plateName: Name.make("hook-coupon"),
		filaments: [head, ...tail],
	})
}

const finishedPrint = (changes: Partial<FinishedPrint> = {}): FinishedPrint => ({
	printerJobId: PrinterJobId.make("1-0"),
	outcome: "success",
	startedAt: new Date(0),
	startKnown: true,
	finishedAt: Option.some(new Date(60_000)),
	progress: Option.some(100),
	// Tray codes 0 and 1 are ams1-1 and ams1-2.
	trayMapping: Option.some([0, 1]),
	file: {
		url: Option.none(),
		gcodeFile: Option.none(),
		subtaskName: Option.some("hook-coupon"),
		plateIndex: Option.none(),
	},
	plate: trusted([black, 40], [white, 10]),
	...changes,
})

const unread = Result.fail(new SliceUnavailable({ kind: "unread", reason: "no file was found" }))

const gramsOf = ({ filaments }: ReturnType<typeof attributePrint>) =>
	Object.fromEntries(filaments.map(({ spoolId, grams }) => [spoolId, grams]))

describe("attributePrint with a file that was not read", () => {
	it("gives each filament of the plate to the tray that holds it, whatever the order", () => {
		const result = attributePrint(
			finishedPrint({ plate: trusted([white, 10], [black, 40]) }),
			unread,
			blackAndWhite,
		)

		expect(gramsOf(result)).toEqual({ [first]: 40, [second]: 10 })
		expect(result).toMatchObject({ needsReview: false, gramsEstimate: Option.some("plate") })
	})

	// The mapping gives an unused slicer filament no tray, and two filaments can share one.
	it("ignores unused entries of the mapping and counts a tray once", () => {
		const result = attributePrint(
			finishedPrint({ trayMapping: Option.some([65535, 0, 0]), plate: trusted([black, 40]) }),
			unread,
			blackAndWhite,
		)

		expect(gramsOf(result)).toEqual({ [first]: 40 })
	})

	it.each<{
		readonly case: string
		readonly print?: Partial<FinishedPrint>
		readonly slots?: ReadonlyArray<ListedPrinterSlot>
		readonly note: string
	}>([
		{
			case: "one tray holds a filament the plate does not list",
			slots: [holding("ams1-1", first, black), holding("ams1-2", second, red)],
			note: "The slot ams1-2 holds elegoo-petg-red, which the plate does not list.",
		},
		{
			case: "one tray has no spool",
			slots: [holding("ams1-1", first, black), slot("ams1-2", Option.none())],
			note: "The print came from ams1-2, which has no spool loaded.",
		},
		{
			case: "one tray waits for its spool to be named",
			slots: [holding("ams1-1", first, black), slot("ams1-2", Option.none(), "asked")],
			note: "The print came from ams1-2, which is waiting for someone to say which spool it holds.",
		},
		{
			case: "a filament of the plate was in no tray the print used",
			print: { trayMapping: Option.some([0]) },
			note: "The plate lists elegoo-petg-white, which no tray the print used is known to hold.",
		},
		{
			case: "two trays hold one filament of the plate",
			print: { plate: trusted([black, 40]) },
			slots: [holding("ams1-1", first, black), holding("ams1-2", second, black)],
			note: "The trays ams1-1 and ams1-2 each hold elegoo-petg-black",
		},
		{
			case: "the printer reported no mapping",
			print: { trayMapping: Option.none() },
			note: "The printer reported no tray for this print.",
		},
		{
			case: "the mapping names an unrecognised tray",
			print: { trayMapping: Option.some([0, 1000]) },
			note: "an unrecognised tray (code 1000)",
		},
		{
			case: "the print stopped with no progress",
			print: { outcome: "cancelled", progress: Option.none() },
			note: "The printer reported no progress to estimate them from. elegoo-petg-black (40.00 g) was planned.",
		},
		{
			case: "the plate was never read",
			print: { plate: Option.none() },
			note: 'spooled did not see this print running as the plate "hook-coupon"',
		},
		{
			case: "the print ends under another name than it started with",
			print: {
				file: {
					url: Option.none(),
					gcodeFile: Option.none(),
					subtaskName: Option.some("hotel"),
					plateIndex: Option.none(),
				},
			},
			note: 'the print started as "hook-coupon" and ended as "hotel"',
		},
		{
			case: "the plate was not trusted",
			print: { plate: Option.some({ _tag: "Distrusted", reason: "it lists no filament grams" }) },
			note: "The plate's grams were not used: it lists no filament grams.",
		},
	])("charges nothing and asks for review when $case", ({ print, slots, note }) => {
		const result = attributePrint(finishedPrint(print), unread, slots ?? blackAndWhite)

		expect(result).toMatchObject({
			filaments: [],
			needsReview: true,
			gramsEstimate: Option.none(),
		})
		expect(Option.getOrThrow(result.reviewNote)).toContain(
			"No grams were recorded: no file was found.",
		)
		expect(Option.getOrThrow(result.reviewNote)).toContain(note)
	})

	it("says in the note of an estimate that an older slice may have used other grams", () => {
		const result = attributePrint(finishedPrint(), unread, blackAndWhite)

		expect(Option.getOrThrow(result.reviewNote)).toContain(
			"If this was an older slice, the grams may differ.",
		)
		expect(result.needsReview).toBe(false)
	})

	it("still asks for review of an estimated print whose end time is unknown", () => {
		const result = attributePrint(
			finishedPrint({ finishedAt: Option.none() }),
			unread,
			blackAndWhite,
		)

		expect(gramsOf(result)).toEqual({ [first]: 40, [second]: 10 })
		expect(result).toMatchObject({ needsReview: true, gramsEstimate: Option.some("plate") })
	})

	it("marks nothing as an estimate when a print stopped before using any filament", () => {
		const result = attributePrint(
			finishedPrint({ outcome: "cancelled", progress: Option.some(0) }),
			unread,
			blackAndWhite,
		)

		expect(result).toMatchObject({ filaments: [], gramsEstimate: Option.none() })
	})
})
