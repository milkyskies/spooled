import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { PlateAtStart } from "../models/plate-at-start"
import { PlateVersionId } from "../models/plate-version"
import { SlotName } from "../models/printer-slot"
import { QueueEntryId } from "../models/queue-entry"
import { SlicedFileId } from "../models/sliced-file"
import { isWarning, SlotLine } from "../models/slot-line"
import type { SlotLoad } from "../models/slot-load"
import { SpoolId } from "../models/spool"
import { FilamentKey, Grams, Name, PositiveGrams } from "../models/values"
import { describeSlotLine, type SlotBooks, slotLinesOfPlate, slotLinesOfRun } from "./slot-lines"

const black = FilamentKey.make("petg-black")
const white = FilamentKey.make("petg-white")
const spoolA = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11")
const spoolB = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b12")
const spoolC = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b13")

const slot = (name: string, spoolId: SpoolId | undefined, filamentKey: FilamentKey | undefined) =>
	({
		slot: SlotName.make(name),
		assignment: "manual",
		spoolId: Option.fromUndefinedOr(spoolId),
		filamentKey: Option.fromUndefinedOr(filamentKey),
		reportedMaterial: Option.none(),
		reportedColourHex: Option.none(),
	}) satisfies SlotLoad

const spool = (id: SpoolId, remainingGrams: number, status: "open" | "empty" = "open") => ({
	id,
	status,
	remainingGrams: Grams.make(remainingGrams),
})

const books = (overrides: Partial<SlotBooks>): SlotBooks => ({
	slots: [],
	spools: [],
	filaments: new Map([
		[black, { name: Name.make("Black PETG") }],
		[white, { name: Name.make("White PETG") }],
	]),
	...overrides,
})

const need = (filamentKey: FilamentKey, grams: number) => ({
	filamentKey,
	grams: PositiveGrams.make(grams),
})

describe("slotLinesOfPlate", () => {
	it("is short when the slot holds fewer grams than the plate needs", () => {
		const lines = slotLinesOfPlate(
			[need(black, 32)],
			books({ slots: [slot("ams1-2", spoolA, black)], spools: [spool(spoolA, 18)] }),
		)

		expect(lines).toEqual([
			SlotLine.cases.Short.make({
				slot: SlotName.make("ams1-2"),
				leftGrams: Grams.make(18),
				filamentKey: black,
				filamentName: Name.make("Black PETG"),
				neededGrams: PositiveGrams.make(32),
			}),
		])
	})

	it("is enough at the exact grams", () => {
		const [line] = slotLinesOfPlate(
			[need(black, 32)],
			books({ slots: [slot("ams1-2", spoolA, black)], spools: [spool(spoolA, 32)] }),
		)

		expect(line?._tag).toBe("Enough")
	})

	it("names a filament no slot holds", () => {
		const [line] = slotLinesOfPlate([need(white, 10)], books({}))

		expect(line?._tag).toBe("NoSlot")
	})

	it("treats an empty spool as holding nothing", () => {
		const [line] = slotLinesOfPlate(
			[need(black, 10)],
			books({
				slots: [slot("ams1-1", spoolA, black)],
				spools: [spool(spoolA, 400, "empty")],
			}),
		)

		expect(line).toMatchObject({ _tag: "Short", leftGrams: 0 })
	})

	it("lets the fullest of two slots holding the same filament stand for it", () => {
		const [line] = slotLinesOfPlate(
			[need(black, 50)],
			books({
				slots: [slot("ams1-1", spoolA, black), slot("ams1-2", spoolB, black)],
				spools: [spool(spoolA, 20), spool(spoolB, 300)],
			}),
		)

		expect(line).toMatchObject({ _tag: "Enough", slot: "ams1-2" })
	})

	it("ignores grams under a tenth of a gram", () => {
		expect(slotLinesOfPlate([need(white, 0.04)], books({}))).toEqual([])
	})
})

describe("slotLinesOfRun", () => {
	const outsideRun = { startLink: Option.none(), file: Option.none(), fetchable: true }
	const spooledStart = {
		startLink: Option.some({
			startId: "start-1",
			queueEntryId: QueueEntryId.make("01902d4e-7a1c-7c3f-bf2a-0000000000e1"),
			plateId: Option.none(),
			plateName: Name.make("hook"),
		}),
		fetchable: true,
		file: Option.none(),
	}
	const plate: PlateAtStart = {
		_tag: "Trusted",
		plateName: Name.make("hook"),
		filaments: [need(black, 32), need(white, 5)],
	}
	// Tray 1 is ams1-2 and tray 0 is ams1-1.
	const mapping = Option.some([1, 0])

	it("checks each filament against the slot of the tray the report names", () => {
		const lines = slotLinesOfRun(
			plate,
			mapping,
			books({
				slots: [
					slot("ams1-1", spoolB, white),
					slot("ams1-2", spoolA, black),
					slot("ams1-3", spoolC, black),
				],
				spools: [spool(spoolA, 18), spool(spoolB, 100), spool(spoolC, 900)],
			}),
			spooledStart,
		)

		expect(lines.map((line) => line._tag)).toEqual(["Short", "Enough"])
		expect(lines[0]).toMatchObject({ slot: "ams1-2", leftGrams: 18 })
	})

	it("names a used slot with no spool", () => {
		const lines = slotLinesOfRun(
			plate,
			mapping,
			books({
				slots: [slot("ams1-1", spoolB, white), slot("ams1-2", undefined, undefined)],
				spools: [spool(spoolB, 100)],
			}),
			spooledStart,
		)

		expect(lines).toContainEqual(
			SlotLine.cases.NoSpool.make({ slot: SlotName.make("ams1-2"), waiting: false }),
		)
	})

	it("falls back to the plate rule without a tray report", () => {
		const lines = slotLinesOfRun(
			plate,
			Option.none(),
			books({
				slots: [slot("ams1-2", spoolA, black)],
				spools: [spool(spoolA, 18)],
			}),
			spooledStart,
		)

		expect(lines.map((line) => line._tag)).toEqual(["Short", "NoSlot"])
	})

	it("says unknown for a plate that was not trusted", () => {
		const [line] = slotLinesOfRun(
			{ _tag: "Distrusted", reason: "the plate lists no filament grams" },
			mapping,
			books({}),
			outsideRun,
		)

		expect(line?._tag).toBe("Unknown")
	})

	describe("a run started outside spooled", () => {
		const unknownPlate: PlateAtStart = {
			_tag: "Distrusted",
			reason: 'no plate is recorded under the name "spool adapter"',
			unknownPlate: true,
		}
		const file = {
			filaments: [{ type: "PETG", colour: "#000000FF", grams: Grams.make(4.63) }],
			seconds: Option.some(1163),
			slicedFileId: Option.some(SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f1")),
			plateVersionId: Option.none(),
			attempts: 0,
		}

		it("gives one Outside line with the saved file's filaments and minutes", () => {
			expect(
				slotLinesOfRun(unknownPlate, mapping, books({}), {
					...outsideRun,
					file: Option.some(file),
				}),
			).toEqual([
				SlotLine.cases.Outside.make({
					filaments: file.filaments,
					minutes: Option.some(19),
					file: "not-from-plate",
				}),
			])
		})

		it("says the file joined a version when its model is on one", () => {
			const [line] = slotLinesOfRun(unknownPlate, mapping, books({}), {
				...outsideRun,
				file: Option.some({
					...file,
					plateVersionId: Option.some(PlateVersionId.make("01902d4e-7a1c-7c3f-bf2a-0000000000a1")),
				}),
			})

			expect(line).toMatchObject({ _tag: "Outside", file: "from-version" })
		})

		it("says no file is kept after the last attempt, or with no link to fetch", () => {
			const failed = {
				...file,
				slicedFileId: Option.none(),
				attempts: 3,
				filaments: [],
				seconds: Option.none(),
			}
			const [gaveUp] = slotLinesOfRun(unknownPlate, mapping, books({}), {
				...outsideRun,
				file: Option.some(failed),
			})
			const [noLink] = slotLinesOfRun(unknownPlate, mapping, books({}), {
				...outsideRun,
				fetchable: false,
			})

			expect(gaveUp).toMatchObject({ _tag: "Outside", file: "no-file" })
			expect(noLink).toMatchObject({ _tag: "Outside", file: "no-file" })
		})

		it("gives an empty Outside line while no file is saved, which warns of nothing", () => {
			const lines = slotLinesOfRun(unknownPlate, mapping, books({}), outsideRun)

			expect(lines).toEqual([
				SlotLine.cases.Outside.make({ filaments: [], minutes: Option.none(), file: "saving" }),
			])
			expect(lines.filter(isWarning)).toEqual([])
			expect(lines.flatMap((line) => Option.toArray(describeSlotLine(line)))).toEqual([])
		})

		it("says unknown for an unknown plate of a run spooled started", () => {
			const [line] = slotLinesOfRun(unknownPlate, mapping, books({}), spooledStart)

			expect(line?._tag).toBe("Unknown")
		})
	})
})
