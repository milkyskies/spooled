import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Bed, BedId } from "../models/bed"
import { DesignId } from "../models/design"
import { type Filament, FilamentId } from "../models/filament"
import { FilamentTestId } from "../models/filament-test"
import { Fitted, FittedBed, FittedNozzle } from "../models/fitted"
import { Nozzle, NozzleId } from "../models/nozzle"
import { type PlateFilament, PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import type { PrintTemperatures } from "../models/print-temperatures"
import type { ReadinessCheckKind } from "../models/readiness"
import { SpoolId } from "../models/spool"
import { BedKey, FilamentKey, Grams, NozzleKey, PositiveGrams, Slug } from "../models/values"
import { exampleFilament } from "./example-filament"
import { describeTests } from "./filament-tests"
import { plateReadiness, type ReadinessBooks } from "./plate-readiness"

const uuid = (suffix: string) => `01902d4e-7a1c-7c3f-bf2a-0000000000${suffix}`

const nozzle = (suffix: string, key: string) =>
	new Nozzle({
		id: NozzleId.make(uuid(suffix)),
		key: NozzleKey.make(key),
		name: key,
		diameterMm: 0.4,
		flow: "standard",
		material: "Hardened steel",
		fits: "either",
		serial: Option.none(),
		workshopItemId: Option.none(),
		notes: Option.none(),
		retiredAt: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const leftNozzle = nozzle("a1", "left-04")

const rightNozzle = nozzle("a2", "right-04")

const textured = new Bed({
	id: BedId.make(uuid("b1")),
	key: BedKey.make("textured"),
	name: "Textured",
	bedType: "Textured PEI Plate",
	reportedId: Option.none(),
	workshopItemId: Option.none(),
	notes: Option.none(),
	retiredAt: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const unreported = {
	assignment: "manual",
	reportedAt: Option.none(),
	mismatches: [],
	contradicted: false,
	candidateKeys: [],
} as const

const side = (
	position: "left-nozzle" | "right-nozzle",
	fitted: Option.Option<Nozzle>,
	contradicted = false,
) =>
	new FittedNozzle({
		...unreported,
		position,
		nozzle: fitted,
		reported: Option.none(),
		contradicted,
	})

const fittedWith = ({
	left = side("left-nozzle", Option.some(leftNozzle)),
	right = side("right-nozzle", Option.some(rightNozzle)),
	bed = Option.some(textured),
	bedContradicted = false,
} = {}) =>
	new Fitted({
		leftNozzle: left,
		rightNozzle: right,
		bed: new FittedBed({
			...unreported,
			position: "bed",
			bed,
			reportedId: Option.none(),
			contradicted: bedContradicted,
		}),
	})

const limits = {
	nozzleMinC: 230,
	nozzleMaxC: 260,
	bedMinC: 60,
	bedMaxC: 80,
	maxFlowMm3PerS: Option.none(),
	basis: "maker",
	source: "The label.",
} as const

const settings = exampleFilament({ limits: Option.some(limits) })

const passedOn = (position: "left-nozzle" | "right-nozzle", fitted: Nozzle, suffix: string) => ({
	id: FilamentTestId.make(uuid(suffix)),
	filamentKey: settings.key,
	position,
	nozzleKey: fitted.key,
	nozzleDiameterMm: fitted.diameterMm,
	bedKey: textured.key,
	bedType: textured.bedType,
	testedAt: new Date(0),
	passed: true,
	notes: Option.none(),
	printJobId: Option.none(),
	slicerPreset: "Generic PETG",
	nozzleTemperatureC: Option.some(245),
	bedTemperatureC: Option.some(70),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const tests = describeTests(
	[passedOn("left-nozzle", leftNozzle, "c1"), passedOn("right-nozzle", rightNozzle, "c2")],
	settings,
)

const tested = exampleFilament({ ...settings, tests, updatedAt: new Date(1000) })

const checkedAt = new Date(2000)

const temperatures: PrintTemperatures = {
	nozzleMinC: 245,
	nozzleMaxC: 245,
	bedC: Option.some(70),
}

const uses = (fields: Partial<PlateFilament> = {}): PlateFilament => ({
	filamentKey: tested.key,
	grams: PositiveGrams.make(100),
	temperatures: Option.some(temperatures),
	position: Option.some("left-nozzle"),
	...fields,
})

const plate = (fields: Partial<PlateRecord> = {}) =>
	new PlateRecord({
		id: PlateId.make(uuid("d1")),
		designId: DesignId.make(uuid("d2")),
		designSlug: Slug.make("shrimp-hotel"),
		name: "body",
		minutes: Option.none(),
		notes: Option.none(),
		nozzleDiameterMm: Option.some(0.4),
		bedType: Option.some("Textured PEI Plate"),
		slice: Option.some({ current: true, changed: [], checkedAt }),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		outputs: [],
		filaments: [uses()],
		...fields,
	})

const spool = (remainingGrams: number, status: "sealed" | "open" | "empty" = "open") => ({
	id: SpoolId.make(uuid("c1")),
	filamentKey: tested.key,
	remainingGrams: Grams.make(remainingGrams),
	status,
})

const waitingTask = (fields: { readonly done?: boolean; readonly plateSuffix?: string } = {}) => ({
	text: "Print the coupon",
	doneAt: fields.done === true ? Option.some(new Date(0)) : Option.none(),
	neededBeforePlates: [
		{
			id: PlateId.make(uuid(fields.plateSuffix ?? "d1")),
			name: "body",
			designSlug: Slug.make("shrimp-hotel"),
		},
	],
})

const books = (fields: Partial<ReadinessBooks> = {}, filament: Filament = tested) => ({
	fitted: fittedWith(),
	filaments: new Map([[filament.key, filament]]),
	spools: [spool(500)],
	slots: [],
	tasks: [],
	...fields,
})

const checkOf = (kind: ReadinessCheckKind, of: PlateRecord, against: ReadinessBooks = books()) => {
	const check = plateReadiness(of, against).checks.find((found) => found.kind === kind)

	return [check?.state, check && Option.getOrNull(check.detail)]
}

const passes = ["pass", null]

const fails = (detail: string) => ["fail", detail]

const isUnknown = (detail: string) => ["unknown", detail]

describe("plateReadiness", () => {
	it("is ready when every check passes, listed in order with no detail", () => {
		const readiness = plateReadiness(plate(), books())

		expect(readiness.ready).toBe(true)
		expect(readiness.checks).toStrictEqual(
			["slice", "setup", "temperatures", "filament", "tested", "tasks"].map((kind) => ({
				kind,
				state: "pass",
				detail: Option.none(),
			})),
		)
	})

	it("is not ready when one check fails or is unknown", () => {
		expect(plateReadiness(plate({ slice: Option.none() }), books()).ready).toBe(false)
		expect(plateReadiness(plate(), books({ spools: [] })).ready).toBe(false)
	})

	it("leaves the tested check out of a test run and of nothing else", () => {
		const untested = books({}, exampleFilament({ ...tested, tests: [] }))
		const test = plateReadiness(plate(), untested, Option.some("test"))
		const stock = plateReadiness(plate(), untested, Option.some("stock"))

		expect(test.ready).toBe(true)
		expect(test.checks.map(({ kind }) => kind)).toStrictEqual([
			"slice",
			"setup",
			"temperatures",
			"filament",
			"tasks",
		])
		expect(stock.ready).toBe(false)
		expect(
			plateReadiness(plate({ slice: Option.none() }), untested, Option.some("test")).ready,
		).toBe(false)
	})

	describe("slice", () => {
		it("is unknown when never reported", () => {
			expect(checkOf("slice", plate({ slice: Option.none() }))).toStrictEqual(
				isUnknown("Whether the slice is current has not been reported."),
			)
		})

		it("fails with what changed since the slice", () => {
			const slice = Option.some({
				current: false,
				changed: ["anchor.step", "the plate's settings"],
				checkedAt,
			})

			expect(checkOf("slice", plate({ slice }))).toStrictEqual(
				fails("Changed since the plate was sliced: anchor.step, the plate's settings."),
			)
		})

		it("is unknown once a filament of the plate changed after checkedAt", () => {
			const changedAt = (milliseconds: number) =>
				books({}, exampleFilament({ ...tested, updatedAt: new Date(milliseconds) }))

			expect(checkOf("slice", plate(), changedAt(2000))).toStrictEqual(passes)
			expect(checkOf("slice", plate(), changedAt(2001))).toStrictEqual(
				isUnknown("PETG white changed in spooled after the slice was checked."),
			)
			expect(checkOf("slice", plate({ filaments: [] }), changedAt(2001))).toStrictEqual(passes)
		})
	})

	describe("setup", () => {
		it("is unknown when the plate does not say what it was sliced for", () => {
			expect(checkOf("setup", plate({ nozzleDiameterMm: Option.none() }))).toStrictEqual(
				isUnknown("The nozzle size the plate was sliced for is not known."),
			)
			expect(checkOf("setup", plate({ bedType: Option.none() }))).toStrictEqual(
				isUnknown("The build plate type the plate was sliced for is not known."),
			)
		})

		it("is unknown while anything fitted is unknown or contradicted", () => {
			const against = (fitted: Fitted) => checkOf("setup", plate(), books({ fitted }))

			expect(against(fittedWith({ left: side("left-nozzle", Option.none()) }))).toStrictEqual(
				isUnknown("Which left nozzle is fitted is not known."),
			)
			expect(
				against(fittedWith({ right: side("right-nozzle", Option.some(rightNozzle), true) })),
			).toStrictEqual(isUnknown("The printer contradicts the right nozzle recorded as fitted."))
			expect(against(fittedWith({ bed: Option.none() }))).toStrictEqual(
				isUnknown("Which build plate is fitted is not known."),
			)
			expect(against(fittedWith({ bedContradicted: true }))).toStrictEqual(
				isUnknown("The printer contradicts the build plate recorded as fitted."),
			)
		})

		it("fails naming each side and build plate to change", () => {
			const sliced = plate({
				nozzleDiameterMm: Option.some(0.6),
				bedType: Option.some("Supertack Plate"),
			})

			expect(checkOf("setup", sliced)).toStrictEqual(
				fails(
					"Change the left nozzle from 0.4 mm to 0.6 mm. Change the right nozzle from 0.4 mm to 0.6 mm. Change the build plate from Textured PEI Plate to Supertack Plate.",
				),
			)
		})

		it("fails on a known mismatch even when another side is unknown, and says both", () => {
			const fitted = fittedWith({ left: side("left-nozzle", Option.none()) })

			expect(
				checkOf("setup", plate({ nozzleDiameterMm: Option.some(0.6) }), books({ fitted })),
			).toStrictEqual(
				fails(
					"Change the right nozzle from 0.4 mm to 0.6 mm. Which left nozzle is fitted is not known.",
				),
			)
		})
	})

	describe("temperatures", () => {
		const printing = (fields: Partial<PrintTemperatures>) =>
			plate({ filaments: [uses({ temperatures: Option.some({ ...temperatures, ...fields }) })] })

		it("passes at the limits themselves, and with a filament off the bed", () => {
			expect(
				checkOf(
					"temperatures",
					printing({ nozzleMinC: 230, nozzleMaxC: 260, bedC: Option.some(80) }),
				),
			).toStrictEqual(passes)
			expect(checkOf("temperatures", printing({ bedC: Option.none() }))).toStrictEqual(passes)
		})

		it("fails outside the nozzle or bed limits", () => {
			expect(checkOf("temperatures", printing({ nozzleMinC: 229, nozzleMaxC: 261 }))).toStrictEqual(
				fails(
					"PETG white prints with the nozzle at 229 °C, below its lowest of 230 °C. PETG white prints with the nozzle at 261 °C, above its highest of 260 °C.",
				),
			)
			expect(checkOf("temperatures", printing({ bedC: Option.some(59) }))).toStrictEqual(
				fails("PETG white prints with the bed at 59 °C, below its lowest of 60 °C."),
			)
		})

		it("fails a filament without limits, whether or not its temperatures are known", () => {
			const without = books({}, exampleFilament({ ...tested, limits: Option.none() }))
			const unreportedPlate = plate({ filaments: [uses({ temperatures: Option.none() })] })

			expect(checkOf("temperatures", plate(), without)).toStrictEqual(
				fails("PETG white has no limits."),
			)
			expect(checkOf("temperatures", unreportedPlate, without)).toStrictEqual(
				fails("PETG white has no limits."),
			)
		})

		it("is unknown without temperatures or without filaments", () => {
			expect(
				checkOf("temperatures", plate({ filaments: [uses({ temperatures: Option.none() })] })),
			).toStrictEqual(isUnknown("The temperatures PETG white prints with are not known."))
			expect(checkOf("temperatures", plate({ filaments: [] }))).toStrictEqual(
				isUnknown("The plate lists no filament."),
			)
		})
	})

	describe("filament", () => {
		it("passes when one spool holds exactly the grams", () => {
			expect(checkOf("filament", plate(), books({ spools: [spool(100, "sealed")] }))).toStrictEqual(
				passes,
			)
		})

		it("fails when only several spools together, or an empty one, would hold the grams", () => {
			expect(
				checkOf(
					"filament",
					plate(),
					books({ spools: [spool(60), spool(70), spool(900, "empty")] }),
				),
			).toStrictEqual(
				fails("No spool of PETG white holds the 100 g the plate uses. The fullest holds 70 g."),
			)
			expect(checkOf("filament", plate(), books({ spools: [] }))).toStrictEqual(
				fails("No spool of PETG white holds the 100 g the plate uses. None is left."),
			)
		})

		it("is unknown when no filament is listed", () => {
			expect(checkOf("filament", plate({ filaments: [] }))).toStrictEqual(
				isUnknown("The plate lists no filament."),
			)
		})
	})

	describe("tested", () => {
		const onlyOn = (position: "left-nozzle" | "right-nozzle") =>
			tests.filter((test) => test.position === position)
		const testedOn = (position: "left-nozzle" | "right-nozzle", fields: Partial<Filament> = {}) =>
			exampleFilament({ ...tested, tests: onlyOn(position), ...fields })
		const pla = (position: "left-nozzle" | "right-nozzle") =>
			testedOn(position, {
				id: FilamentId.make(uuid("e1")),
				key: FilamentKey.make("genesis-pla-white"),
				name: "PLA white",
			})
		const leftAndRight = (petg: Filament, white: Filament) =>
			[
				plate({
					filaments: [
						uses({ filamentKey: petg.key, position: Option.some("left-nozzle") }),
						uses({ filamentKey: white.key, position: Option.some("right-nozzle") }),
					],
				}),
				books({
					filaments: new Map([
						[petg.key, petg],
						[white.key, white],
					]),
				}),
			] as const

		it("passes when each filament is tested on the nozzle it prints from", () => {
			expect(
				checkOf("tested", ...leftAndRight(testedOn("left-nozzle"), pla("right-nozzle"))),
			).toStrictEqual(passes)
		})

		it("fails naming the nozzle a filament prints from without a passed current test", () => {
			const outdated = exampleFilament({
				...tested,
				tests: tests.map((test) => ({ ...test, current: false })),
			})

			expect(
				checkOf("tested", ...leftAndRight(testedOn("left-nozzle"), pla("left-nozzle"))),
			).toStrictEqual(fails("PLA white is not tested on the right nozzle with Textured."))
			expect(checkOf("tested", plate(), books({}, outdated))).toStrictEqual(
				fails("PETG white is not tested on the left nozzle with Textured."),
			)
		})

		it("neither passes nor fails a plate on a test of the nozzle it does not print from", () => {
			expect(checkOf("tested", plate(), books({}, testedOn("right-nozzle")))).toStrictEqual(
				fails("PETG white is not tested on the left nozzle with Textured."),
			)
			expect(checkOf("tested", plate(), books({}, testedOn("left-nozzle")))).toStrictEqual(passes)
		})

		it("is unknown when the slice did not say which nozzle a filament prints from", () => {
			expect(
				checkOf("tested", plate({ filaments: [uses({ position: Option.none() })] })),
			).toStrictEqual(isUnknown("Which nozzle PETG white prints from is not known."))
		})

		it("is unknown only while what is fitted for the nozzle in use is not known", () => {
			const noBed = books({ fitted: fittedWith({ bed: Option.none() }) })
			const noRight = books({
				fitted: fittedWith({ right: side("right-nozzle", Option.none()) }),
			})
			const noLeft = books({ fitted: fittedWith({ left: side("left-nozzle", Option.none()) }) })
			const detail =
				"What is fitted is not fully known, so the test of PETG white on the left nozzle cannot be checked."

			expect(checkOf("tested", plate(), noBed)).toStrictEqual(isUnknown(detail))
			expect(checkOf("tested", plate(), noLeft)).toStrictEqual(isUnknown(detail))
			expect(checkOf("tested", plate(), noRight)).toStrictEqual(passes)
		})

		it("is unknown when no filament is listed", () => {
			expect(checkOf("tested", plate({ filaments: [] }))).toStrictEqual(
				isUnknown("The plate lists no filament."),
			)
		})
	})

	describe("tasks", () => {
		it("fails while an open task is needed before the plate", () => {
			expect(checkOf("tasks", plate(), books({ tasks: [waitingTask()] }))).toStrictEqual(
				fails("Open task: Print the coupon."),
			)
		})

		it("adds no second full stop to a task whose text already ends a sentence", () => {
			const texts = ["Measure the gap, about 1.5 mm.", "Does the lid fit?", "Print the coupon"]
			const tasks = texts.map((text) => ({ ...waitingTask(), text }))

			expect(checkOf("tasks", plate(), books({ tasks }))).toStrictEqual(
				fails(
					"Open task: Measure the gap, about 1.5 mm. Open task: Does the lid fit? Open task: Print the coupon.",
				),
			)
		})

		it("passes once the task is done, and for a task of another plate", () => {
			const tasks = [waitingTask({ done: true }), waitingTask({ plateSuffix: "d9" })]

			expect(checkOf("tasks", plate(), books({ tasks }))).toStrictEqual(passes)
		})
	})
})
