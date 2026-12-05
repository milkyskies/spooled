import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { RunStart } from "../models/run-start"
import { FilamentKey, Name, PositiveGrams, Slug } from "../models/values"
import { judgePlate } from "./judge-plate"
import { PlateMatch } from "./match-plate"

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 10, minute))

const plate = (changes: Partial<PlateRecord> = {}) =>
	new PlateRecord({
		id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c10"),
		designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c11"),
		designSlug: Slug.make("banto-mount"),
		name: Name.make("hook-coupon"),
		minutes: Option.none(),
		notes: Option.none(),
		outputs: [],
		filaments: [
			{
				filamentKey: FilamentKey.make("elegoo-petg-black"),
				grams: PositiveGrams.make(53.22),
				temperatures: Option.none(),
				position: Option.none(),
			},
		],
		slice: Option.some({ current: true, changed: [], checkedAt: at(0) }),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: at(0),
		updatedAt: at(0),
		...changes,
	})

const judged = (stored: PlateRecord, start: RunStart) =>
	judgePlate({
		match: PlateMatch.Matched({ plate: stored }),
		plateName: "hook-coupon",
		start,
		filaments: new Map(),
	})

const seen = RunStart.Seen({ at: at(10) })

describe("judgePlate", () => {
	it.each([
		{
			start: "a start it saw, at the moment of the change",
			run: seen,
			changed: 10,
			tag: "Trusted",
		},
		{ start: "a start it saw, before the change", run: seen, changed: 11, tag: "Distrusted" },
		// The printer's clock is allowed to be five minutes out.
		{
			start: "the printer's start, five minutes after the change",
			run: RunStart.Reported({ at: at(10) }),
			changed: 5,
			tag: "Trusted",
		},
		{
			start: "the printer's start, four minutes after the change",
			run: RunStart.Reported({ at: at(10) }),
			changed: 6,
			tag: "Distrusted",
		},
		{ start: "an unknown start", run: RunStart.Unknown(), changed: 0, tag: "Distrusted" },
	])("judges a plate $tag for $start", ({ run, changed, tag }) => {
		expect(judged(plate({ updatedAt: at(changed) }), run)._tag).toBe(tag)
	})

	it.each([
		{ plate: "a slice never reported", changes: { slice: Option.none() }, why: "no report" },
		{
			plate: "a slice that is not current",
			changes: {
				slice: Option.some({ current: false, changed: ["hook.step"], checkedAt: at(0) }),
			},
			why: "not current",
		},
		{ plate: "no filament", changes: { filaments: [] }, why: "lists no filament grams" },
	])("distrusts a plate with $plate", ({ changes, why }) => {
		expect(judged(plate(changes), seen)).toMatchObject({
			_tag: "Distrusted",
			reason: expect.stringContaining(why),
		})
	})

	it("distrusts a name that plates of two designs share", () => {
		const match = PlateMatch.Ambiguous({ name: "hook-coupon", designSlugs: ["banto", "shrimp"] })

		expect(
			judgePlate({ match, plateName: "hook-coupon", start: seen, filaments: new Map() }),
		).toMatchObject({
			_tag: "Distrusted",
			reason: 'the designs banto and shrimp each have a plate named "hook-coupon"',
		})
	})

	it("marks a name that no plate has as an unknown plate, and only that", () => {
		const judgedAs = (match: PlateMatch) =>
			judgePlate({ match, plateName: "spool adapter", start: seen, filaments: new Map() })

		expect(judgedAs(PlateMatch.Unmatched())).toStrictEqual({
			_tag: "Distrusted",
			reason: 'no plate is recorded under the name "spool adapter"',
			unknownPlate: true,
		})
		expect(
			judgedAs(PlateMatch.Ambiguous({ name: "spool adapter", designSlugs: ["a", "b"] })),
		).not.toHaveProperty("unknownPlate")
	})
})
