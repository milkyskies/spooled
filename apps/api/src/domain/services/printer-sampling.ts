import { Array as Arr, Option } from "effect"
import type { PrinterReading } from "../models/live-printer-status"
import { PrinterSample } from "../models/printer-sample"

const minuteMs = 60_000

// The most points one chart gets.
const maxPoints = 300

const isHeating = (reading: PrinterReading) =>
	[reading.nozzle, reading.bed].some((heater) =>
		Option.exists(heater, ({ target }) => Option.exists(target, (degrees) => degrees > 0)),
	)

// None unless the printer is connected and printing or heating. A cold idle printer is not worth a row a minute.
export const sampleOf = (reading: PrinterReading, now: Date): Option.Option<PrinterSample> => {
	const active = reading.state === "printing" || reading.state === "paused" || isHeating(reading)

	if (!reading.connected || !active) return Option.none()

	return Option.some(
		new PrinterSample({
			at: new Date(Math.floor(now.getTime() / minuteMs) * minuteMs),
			nozzle: Option.map(reading.nozzle, ({ current }) => current),
			nozzleTarget: Option.flatMap(reading.nozzle, ({ target }) => target),
			bed: Option.map(reading.bed, ({ current }) => current),
			bedTarget: Option.flatMap(reading.bed, ({ target }) => target),
			chamber: Option.map(reading.chamber, ({ current }) => current),
		}),
	)
}

const average = (values: ReadonlyArray<Option.Option<number>>) => {
	const known = Arr.getSomes(values)

	if (known.length === 0) return Option.none<number>()

	return Option.some(
		Math.round((known.reduce((sum, value) => sum + value, 0) / known.length) * 10) / 10,
	)
}

// The minutes each point of a chart covers, so that the hours asked for fit in maxPoints.
export const bucketMinutesFor = (hours: number) => Math.max(1, Math.ceil((hours * 60) / maxPoints))

// Averages samples into buckets of bucketMinutes. A bucket with no sample is left out, so a gap stays a gap.
export const reduceSamples = (
	samples: ReadonlyArray<PrinterSample>,
	bucketMinutes: number,
): ReadonlyArray<PrinterSample> => {
	const span = bucketMinutes * minuteMs
	const buckets = Arr.groupBy(samples, ({ at }) => String(Math.floor(at.getTime() / span)))

	return Object.entries(buckets)
		.map(([bucket, inBucket]) => ({ start: Number(bucket) * span, inBucket }))
		.toSorted((left, right) => left.start - right.start)
		.map(
			({ start, inBucket }) =>
				new PrinterSample({
					at: new Date(start),
					nozzle: average(inBucket.map((sample) => sample.nozzle)),
					nozzleTarget: average(inBucket.map((sample) => sample.nozzleTarget)),
					bed: average(inBucket.map((sample) => sample.bed)),
					bedTarget: average(inBucket.map((sample) => sample.bedTarget)),
					chamber: average(inBucket.map((sample) => sample.chamber)),
				}),
		)
}
