import { describe, expect, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import { FilamentLimits } from "../models/filament-limits"
import { noRecipe } from "../models/filament-recipe"
import type { FilamentBedSetting } from "../models/filament-settings"
import { exampleFilament } from "./example-filament"
import { temperatureOutsideLimits } from "./filament-limits"

const encoded = {
	nozzleMinC: 230,
	nozzleMaxC: 260,
	bedMinC: 60,
	bedMaxC: 80,
	maxFlowMm3PerS: 12.5,
	basis: "maker",
	source: "The label on the spool.",
}

const limits = Option.some(Schema.decodeUnknownSync(FilamentLimits)(encoded))

const nozzleAt = (temperatureC: number | null) => ({
	nozzleSettings: [
		{
			diameterMm: 0.4 as const,
			slicerPreset: "Generic PETG",
			nozzleTemperatureC: Option.fromNullOr(temperatureC),
			recipe: noRecipe,
		},
	],
})

const bedAt = (temperatureC: number, usable: boolean) => {
	const setting: FilamentBedSetting = {
		bedType: "Textured PEI Plate",
		usable,
		bedTemperatureC: Option.some(temperatureC),
	}

	return { bedSettings: [setting] }
}

const broken = (fields: Parameters<typeof exampleFilament>[0]) =>
	Option.map(
		temperatureOutsideLimits(exampleFilament({ limits, ...fields })),
		({ setting, temperatureC, limit, limitC }) => [setting, temperatureC, limit, limitC],
	)

describe("temperatureOutsideLimits", () => {
	it("names the temperature and the limit it breaks, and allows the limits themselves", () => {
		expect(broken(nozzleAt(229))).toEqual(
			Option.some(["nozzleTemperatureC", 229, "nozzleMinC", 230]),
		)
		expect(broken(nozzleAt(261))).toEqual(
			Option.some(["nozzleTemperatureC", 261, "nozzleMaxC", 260]),
		)
		expect(broken(bedAt(59, true))).toEqual(Option.some(["bedTemperatureC", 59, "bedMinC", 60]))
		expect(broken(bedAt(81, true))).toEqual(Option.some(["bedTemperatureC", 81, "bedMaxC", 80]))
		expect(broken({ ...nozzleAt(230), ...bedAt(80, true) })).toEqual(Option.none())
		expect(broken({ ...nozzleAt(260), ...bedAt(60, true) })).toEqual(Option.none())
	})

	it("ignores a temperature that is not set, an unusable build plate, and a filament with no limits", () => {
		expect(broken({ ...nozzleAt(null), ...bedAt(100, false) })).toEqual(Option.none())
		expect(broken({ ...nozzleAt(300), limits: Option.none() })).toEqual(Option.none())
	})

	it("puts both numbers in the message", () => {
		const [error] = Option.toArray(
			temperatureOutsideLimits(exampleFilament({ limits, ...nozzleAt(270) })),
		)

		expect(error?.message).toContain("270 °C")
		expect(error?.message).toContain("260 °C")
	})
})

describe("FilamentLimits", () => {
	const isValid = (fields: Record<string, unknown>) =>
		Option.isSome(Schema.decodeUnknownOption(FilamentLimits)({ ...encoded, ...fields }))

	it("accepts equal bounds and no flow", () => {
		expect(isValid({ nozzleMinC: 260, bedMinC: 80, maxFlowMm3PerS: null })).toBe(true)
	})

	it.each([
		{ nozzleMinC: 261 },
		{ bedMinC: 81 },
		{ nozzleMinC: 149 },
		{ nozzleMaxC: 351 },
		{ nozzleMinC: 230.5 },
		{ bedMinC: 19 },
		{ bedMaxC: 121 },
		{ maxFlowMm3PerS: 0 },
		{ maxFlowMm3PerS: 60.1 },
		{ basis: "guess" },
		{ source: " " },
		{ source: undefined },
		{ maxFlowMm3PerS: undefined },
	])("refuses %j", (fields) => {
		expect(isValid(fields)).toBe(false)
	})
})
