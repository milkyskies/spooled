import type { HeaterSample } from "@/models/printer-history"

export interface ChartFrame {
	readonly from: Date
	readonly to: Date
	readonly lowest: number
	readonly highest: number
	readonly width: number
	readonly height: number
}

const place = (frame: ChartFrame, at: Date, value: number) => {
	const x =
		((at.getTime() - frame.from.getTime()) / (frame.to.getTime() - frame.from.getTime())) *
		frame.width
	const y = frame.height - ((value - frame.lowest) / (frame.highest - frame.lowest)) * frame.height

	return `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`
}

// One path for a line of the chart. A time with no sample longer than the gap breaks the line, so a lost connection never shows as a straight line across it.
export const linePath = (
	samples: ReadonlyArray<HeaterSample>,
	read: (sample: HeaterSample) => number | undefined,
	frame: ChartFrame,
	gapMinutes: number,
) => {
	let path = ""
	let last: Date | undefined

	for (const sample of samples) {
		const value = read(sample)

		if (value === undefined) {
			last = undefined
			continue
		}

		const joins = last !== undefined && sample.at.getTime() - last.getTime() <= gapMinutes * 60_000

		path += `${joins ? "L" : "M"}${place(frame, sample.at, value)}`
		last = sample.at
	}

	return path
}

// The range of every value the chart draws, with a margin, so that the lines never touch its edge.
export const valueRange = (samples: ReadonlyArray<HeaterSample>) => {
	const values = samples.flatMap((sample) =>
		[sample.nozzle, sample.nozzleTarget, sample.bed, sample.bedTarget, sample.chamber].filter(
			(value) => value !== undefined,
		),
	)

	if (values.length === 0) return { lowest: 0, highest: 100 }

	const lowest = Math.floor(Math.min(...values) / 10) * 10
	const highest = Math.ceil(Math.max(...values) / 10) * 10

	return { lowest, highest: highest === lowest ? lowest + 10 : highest }
}
