import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { AmsUnitName, AmsUnitReading, type DryPhase } from "../models/ams-unit"
import { type DryingWatch, noWatch, watchDrying } from "./drying-cycle"

const ams1 = AmsUnitName.make("ams1")

const reading = (dryPhase: DryPhase, dryMinutesLeft?: number) =>
	new AmsUnitReading({
		unit: ams1,
		humidityPercent: Option.none(),
		dryPhase: Option.some(dryPhase),
		dryMinutesLeft: Option.fromNullishOr(dryMinutesLeft),
		dryTemperature: Option.none(),
	})

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 2, 0, minutes))

// Plays the readings in order, one per entry with its minute, and returns every stamp.
const play = (steps: ReadonlyArray<readonly [number, AmsUnitReading]>) =>
	steps.reduce<readonly [DryingWatch, ReadonlyArray<string>]>(
		([watch, stamps], [minute, one]) => {
			const [next, stamped] = watchDrying(watch, [one], at(minute))

			return [next, [...stamps, ...stamped]]
		},
		[noWatch, []],
	)[1]

describe("watchDrying", () => {
	it("stamps a cycle watched from its start to the end of its countdown", () => {
		expect(
			play([
				[0, reading("off")],
				[1, reading("checking", 0)],
				[2, reading("drying", 480)],
				[400, reading("drying", 80)],
				[480, reading("drying", 2)],
				[482, reading("cooling", 0)],
				[500, reading("off", 0)],
			]),
		).toEqual(["ams1"])
	})

	it("stamps a cycle the firmware ended early after half of its length", () => {
		expect(
			play([
				[0, reading("off")],
				[1, reading("drying", 480)],
				[250, reading("drying", 231)],
				[251, reading("stopping", 0)],
				[260, reading("off", 0)],
			]),
		).toEqual(["ams1"])
	})

	it("does not stamp a cycle stopped before half of its length", () => {
		expect(
			play([
				[0, reading("off")],
				[1, reading("drying", 480)],
				[100, reading("drying", 381)],
				[101, reading("stopping", 0)],
				[110, reading("off", 0)],
			]),
		).toEqual([])
	})

	it("stamps a cycle first seen under way only when it is seen running to its end", () => {
		expect(
			play([
				[0, reading("drying", 300)],
				[200, reading("drying", 100)],
				[210, reading("off", 0)],
			]),
		).toEqual([])
		expect(
			play([
				[0, reading("drying", 300)],
				[298, reading("drying", 2)],
				[305, reading("off", 0)],
			]),
		).toEqual(["ams1"])
	})

	it("stamps nothing for a cycle that ends in a fault", () => {
		expect(
			play([
				[0, reading("off")],
				[1, reading("drying", 480)],
				[400, reading("drying", 80)],
				[401, reading("error", 0)],
				[402, reading("off", 0)],
			]),
		).toEqual([])
	})

	it("stamps nothing when the watch is lost through the end of the cycle", () => {
		const [watch] = watchDrying(noWatch, [reading("drying", 10)], at(0))
		const [afterLoss, stamped] = watchDrying(noWatch, [reading("off", 0)], at(30))

		expect(watch.cycles.size).toBe(1)
		expect(stamped).toEqual([])
		expect(afterLoss.cycles.size).toBe(0)
	})

	it("stamps a repeated report of an ended cycle once", () => {
		expect(
			play([
				[0, reading("drying", 480)],
				[479, reading("drying", 1)],
				[480, reading("off", 0)],
				[481, reading("off", 0)],
			]),
		).toEqual(["ams1"])
	})
})
