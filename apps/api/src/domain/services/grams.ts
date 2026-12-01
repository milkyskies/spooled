import { Array as Arr, Option } from "effect"
import type { PrintJobFilament } from "../models/print-job"
import type { SpoolId } from "../models/spool"
import { PositiveGrams } from "../models/values"

export type Usage = Pick<PrintJobFilament, "spoolId" | "grams">

// Grams are counted in whole hundredths, which is what the database stores, so a spool moves by exactly what the print records.
export const toHundredths = (grams: number) => Math.round(grams * 100)

export const storedGrams = (grams: number) => PositiveGrams.make(toHundredths(grams) / 100)

export type GramsMoved = {
	readonly spoolId: SpoolId
	readonly from: Option.Option<Usage["grams"]>
	readonly to: Option.Option<Usage["grams"]>
	// Positive when the print now records more from the spool.
	readonly addedGrams: number
}

const gramsOn = (usages: ReadonlyArray<Usage>, spoolId: SpoolId) =>
	Arr.findFirst(usages, (usage) => usage.spoolId === spoolId).pipe(Option.map(({ grams }) => grams))

const orZero = (grams: Option.Option<number>) => toHundredths(Option.getOrElse(grams, () => 0))

// One entry for each spool whose grams differ, in spool id order.
export const gramsMoved = (
	before: ReadonlyArray<Usage>,
	after: ReadonlyArray<Usage>,
): ReadonlyArray<GramsMoved> =>
	Array.from(new Set([...before, ...after].map((usage) => usage.spoolId)))
		.toSorted((a, b) => a.localeCompare(b))
		.map((spoolId) => {
			const from = gramsOn(before, spoolId)
			const to = gramsOn(after, spoolId)

			return { spoolId, from, to, addedGrams: (orZero(to) - orZero(from)) / 100 }
		})
		.filter((moved) => moved.addedGrams !== 0)
