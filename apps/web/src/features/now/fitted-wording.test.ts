import { describe, expect, it } from "vitest"
import { Bed } from "@/models/bed"
import { FittedBed, FittedNozzle } from "@/models/fitted"
import { Nozzle } from "@/models/nozzle"
import { bedView, nozzleView } from "./fitted-wording"

const nozzle = (key: string, changes: Partial<Nozzle> = {}) =>
	new Nozzle({
		key,
		name: key,
		diameterMm: 0.4,
		flow: "standard",
		material: "Hardened steel",
		fits: "left",
		serial: undefined,
		notes: undefined,
		retired: false,
		...changes,
	})

const fittedNozzle = (changes: Partial<FittedNozzle> = {}) =>
	new FittedNozzle({
		position: "left-nozzle",
		nozzle: undefined,
		reported: undefined,
		assignment: "asked",
		mismatches: [],
		contradicted: false,
		candidateKeys: [],
		...changes,
	})

describe("nozzleView", () => {
	it("offers the nozzles that fit the side and are not retired", () => {
		const view = nozzleView(fittedNozzle(), [
			nozzle("left"),
			nozzle("right", { fits: "right" }),
			nozzle("either", { fits: "either" }),
			nozzle("old", { retired: true }),
		])

		expect(view.choices.map(({ key }) => key)).toEqual(["left", "either"])
	})

	it("shows a code it cannot place as the printer reported it", () => {
		const reported = { diameterMm: 0.4, type: "HU01", flow: undefined, serial: undefined }

		expect(nozzleView(fittedNozzle({ reported }), []).reports).toBe("0.4 mm, type HU01")
	})

	it("offers only the candidates as the answer to a question", () => {
		const view = nozzleView(fittedNozzle({ candidateKeys: ["two"] }), [
			nozzle("one"),
			nozzle("two"),
		])

		expect(view.asked).toBe(true)
		expect(view.candidates.map(({ key }) => key)).toEqual(["two"])
	})

	it("words a contradiction with both values", () => {
		const view = nozzleView(
			fittedNozzle({
				nozzle: nozzle("one"),
				assignment: "manual",
				contradicted: true,
				mismatches: [{ field: "diameterMm", fitted: "0.6", reported: "0.4" }],
			}),
			[],
		)

		expect(view.mismatches).toEqual(["The printer reports diameter 0.4 mm, recorded is 0.6 mm."])
	})
})

describe("bedView", () => {
	it("tells an emptied position from an unknown one", () => {
		const fitted = {
			position: "bed",
			bed: undefined,
			reportedId: undefined,
			mismatches: [],
			contradicted: false,
			candidateKeys: [],
		} as const
		const beds: ReadonlyArray<Bed> = []

		expect(bedView(new FittedBed({ ...fitted, assignment: "manual" }), beds).emptied).toBe(true)
		expect(bedView(new FittedBed({ ...fitted, assignment: "auto" }), beds).emptied).toBe(false)
	})

	it("says a saved code is linked, and repeats the report only when it differs", () => {
		const bed = new Bed({
			key: "smooth",
			name: "Smooth",
			bedType: "High Temp Plate",
			reportedId: "P0101",
			notes: undefined,
			retired: false,
		})
		const view = (reportedId: string) =>
			bedView(
				new FittedBed({
					position: "bed",
					bed,
					reportedId,
					assignment: "manual",
					mismatches: [],
					contradicted: false,
					candidateKeys: [],
				}),
				[bed],
			)

		expect(view("P0101")).toMatchObject({
			linked: "The printer's code P0101 is linked",
			reports: undefined,
		})
		expect(view("P0202").reports).toBe("plate id P0202")
	})
})
