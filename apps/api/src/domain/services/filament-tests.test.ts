import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { Filament } from "../models/filament"
import { noRecipe } from "../models/filament-recipe"
import { FilamentTestId, type StoredFilamentTest } from "../models/filament-test"
import { BedKey, Grams, NozzleKey } from "../models/values"
import { exampleFilament } from "./example-filament"
import { describeTests, isTestedOn } from "./filament-tests"
import { filamentWarnings } from "./filament-warnings"

const setup = {
	position: "left-nozzle",
	nozzleKey: NozzleKey.make("left-04"),
	nozzleName: "Left 0.4",
	bedKey: BedKey.make("textured"),
	bedName: "Textured",
} as const

const settings = exampleFilament()

const test = (day: number, fields: Partial<StoredFilamentTest> = {}): StoredFilamentTest => ({
	id: FilamentTestId.make(`01902d4e-7a1c-7c3f-bf2a-${day.toString().padStart(12, "0")}`),
	filamentKey: settings.key,
	position: setup.position,
	nozzleKey: setup.nozzleKey,
	nozzleDiameterMm: 0.4,
	bedKey: setup.bedKey,
	bedType: "Textured PEI Plate",
	testedAt: new Date(Date.UTC(2026, 10, day)),
	passed: true,
	notes: Option.none(),
	printJobId: Option.none(),
	slicerPreset: "Generic PETG",
	nozzleTemperatureC: Option.some(245),
	bedTemperatureC: Option.some(70),
	createdAt: new Date(0),
	updatedAt: new Date(0),
	...fields,
})

const currentWith = (filament: Pick<Filament, "nozzleSettings" | "bedSettings">) =>
	describeTests([test(1)], filament).map(({ current }) => current)

const withTests = (...tests: ReadonlyArray<StoredFilamentTest>) =>
	exampleFilament({ tests: describeTests(tests, settings) })

describe("describeTests", () => {
	it("is current while the settings equal the copy", () => {
		expect(currentWith(settings)).toEqual([true])
	})

	it("is outdated once the preset, a temperature or the build plate's use changes", () => {
		const nozzle = (fields: {
			slicerPreset?: string
			nozzleTemperatureC?: Option.Option<number>
		}) =>
			currentWith({
				...settings,
				nozzleSettings: settings.nozzleSettings.map((setting) => ({ ...setting, ...fields })),
			})
		const bed = (fields: { usable?: boolean; bedTemperatureC?: Option.Option<number> }) =>
			currentWith({
				...settings,
				bedSettings: settings.bedSettings.map((setting) => ({ ...setting, ...fields })),
			})

		expect(nozzle({ slicerPreset: "Other" })).toEqual([false])
		expect(nozzle({ nozzleTemperatureC: Option.some(250) })).toEqual([false])
		expect(nozzle({ nozzleTemperatureC: Option.none() })).toEqual([false])
		expect(bed({ bedTemperatureC: Option.none() })).toEqual([false])
		expect(bed({ usable: false })).toEqual([false])
		expect(currentWith({ ...settings, nozzleSettings: [] })).toEqual([false])
		expect(currentWith({ ...settings, bedSettings: [] })).toEqual([false])
	})

	it("stays current when another diameter or build plate type changes", () => {
		expect(
			currentWith({
				nozzleSettings: [
					...settings.nozzleSettings,
					{
						diameterMm: 0.6,
						slicerPreset: "Other",
						nozzleTemperatureC: Option.none(),
						recipe: noRecipe,
					},
				],
				bedSettings: settings.bedSettings.filter(({ usable }) => usable),
			}),
		).toEqual([true])
	})
})

describe("isTestedOn", () => {
	it("needs the newest current test on the setup to have passed", () => {
		const outdated = { slicerPreset: "Old" }

		expect(isTestedOn(withTests(), setup)).toBe(false)
		expect(isTestedOn(withTests(test(1)), setup)).toBe(true)
		expect(isTestedOn(withTests(test(1), test(2, { passed: false })), setup)).toBe(false)
		expect(isTestedOn(withTests(test(3), test(2, { passed: false })), setup)).toBe(true)
		expect(isTestedOn(withTests(test(1, outdated)), setup)).toBe(false)
		expect(isTestedOn(withTests(test(1), test(2, { passed: false, ...outdated })), setup)).toBe(
			true,
		)
	})

	it("counts only tests of the same position, nozzle and build plate", () => {
		expect(isTestedOn(withTests(test(1, { position: "right-nozzle" })), setup)).toBe(false)
		expect(isTestedOn(withTests(test(1, { nozzleKey: NozzleKey.make("other") })), setup)).toBe(
			false,
		)
		expect(isTestedOn(withTests(test(1, { bedKey: BedKey.make("other") })), setup)).toBe(false)
	})

	it("takes the last recorded of two tests of the same moment", () => {
		const later = { createdAt: new Date(1), testedAt: test(1).testedAt, passed: false }

		expect(isTestedOn(withTests(test(1), test(2, later)), setup)).toBe(false)
	})
})

describe("filamentWarnings", () => {
	const plate = {
		filaments: [
			{
				filamentKey: settings.key,
				grams: Grams.make(10),
				temperatures: Option.none(),
				position: Option.none(),
			},
		],
	}
	const warn = (filament: Filament, setups: ReadonlyArray<typeof setup>) =>
		filamentWarnings(plate, new Map([[filament.key, filament]]), setups)
	const limits = Option.some({
		nozzleMinC: 230,
		nozzleMaxC: 260,
		bedMinC: 60,
		bedMaxC: 80,
		maxFlowMm3PerS: Option.none(),
		basis: "maker" as const,
		source: "The label.",
	})

	it("names missing limits and each fitted setup with no passed test", () => {
		expect(warn(settings, [setup])).toEqual([
			{
				filamentKey: settings.key,
				filamentName: settings.name,
				noLimits: true,
				untestedOn: [setup],
			},
		])
	})

	it("gives no test warning when nothing is known to be fitted, and none at all when all is well", () => {
		expect(warn(settings, []).map(({ untestedOn }) => untestedOn)).toEqual([[]])
		expect(warn(exampleFilament({ limits }), [])).toEqual([])
		expect(
			warn(exampleFilament({ limits, tests: describeTests([test(1)], settings) }), [setup]),
		).toEqual([])
	})

	it("warns only about the nozzle the slice prints the filament from", () => {
		const right = {
			...setup,
			position: "right-nozzle",
			nozzleKey: NozzleKey.make("right-04"),
		} as const
		const filament = exampleFilament({ limits, tests: describeTests([test(1)], settings) })
		const printsFrom = (position: "left-nozzle" | "right-nozzle") =>
			filamentWarnings(
				{
					filaments: [
						{
							filamentKey: settings.key,
							grams: Grams.make(10),
							temperatures: Option.none(),
							position: Option.some(position),
						},
					],
				},
				new Map([[filament.key, filament]]),
				[setup, right],
			).map(({ untestedOn }) => untestedOn)

		expect(printsFrom("left-nozzle")).toEqual([])
		expect(printsFrom("right-nozzle")).toEqual([[right]])
	})
})
