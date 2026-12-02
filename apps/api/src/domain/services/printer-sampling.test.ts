import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { blankReading, PrinterReading } from "../models/live-printer-status"
import { PrinterSample } from "../models/printer-sample"
import { bucketMinutesFor, reduceSamples, sampleOf } from "./printer-sampling"

const reading = (over: Partial<ConstructorParameters<typeof PrinterReading>[0]> = {}) =>
	new PrinterReading({
		...blankReading({ connected: true, state: "printing", updatedAt: Option.none() }),
		nozzle: Option.some({ current: 210.4, target: Option.some(220) }),
		bed: Option.some({ current: 60, target: Option.some(60) }),
		chamber: Option.some({ current: 33, target: Option.none() }),
		...over,
	})

const at = new Date("2026-12-02T10:00:42Z")

describe("a printer sample", () => {
	it("is taken for the minute and carries the heaters with their targets", () => {
		const sample = sampleOf(reading(), at)

		expect(Option.getOrThrow(sample)).toMatchObject({
			at: new Date("2026-12-02T10:00:00Z"),
			nozzle: Option.some(210.4),
			nozzleTarget: Option.some(220),
			bed: Option.some(60),
			chamber: Option.some(33),
		})
	})

	it("is taken while a heater heats an idle printer", () => {
		expect(Option.isSome(sampleOf(reading({ state: "idle" }), at))).toBe(true)
	})

	it("is not taken from a cold idle printer", () => {
		const cold = reading({
			state: "idle",
			nozzle: Option.some({ current: 24, target: Option.some(0) }),
			bed: Option.some({ current: 24, target: Option.none() }),
		})

		expect(Option.isNone(sampleOf(cold, at))).toBe(true)
	})

	it("is not taken without a connection", () => {
		expect(Option.isNone(sampleOf(reading({ connected: false }), at))).toBe(true)
	})
})

describe("the history of a chart", () => {
	const sample = (minute: number, nozzle: number) =>
		new PrinterSample({
			at: new Date(minute * 60_000),
			nozzle: Option.some(nozzle),
			nozzleTarget: Option.none(),
			bed: Option.none(),
			bedTarget: Option.none(),
			chamber: Option.none(),
		})

	it("gives each hour range a bucket that fits 300 points", () => {
		expect([1, 6, 24, 168].map(bucketMinutesFor)).toEqual([1, 2, 5, 34])
	})

	it("averages the samples of a bucket and leaves an empty bucket out as a gap", () => {
		const reduced = reduceSamples([sample(0, 100), sample(1, 110), sample(20, 200)], 5)

		expect(reduced.map(({ at: start, nozzle }) => [start.getTime() / 60_000, nozzle])).toEqual([
			[0, Option.some(105)],
			[20, Option.some(200)],
		])
	})
})
