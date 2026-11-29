import { Option } from "effect"
import { PrintJobDetail, type PrintJobRecord } from "../models/print-job"
import type { Settings } from "../models/settings"
import { filamentCost, filamentCostYen } from "./filament-cost"
import { add, type Fraction, fraction, roundToYen, toHundredths, zero } from "./fraction"

// 60 minutes an hour and 1000 watts a kilowatt, with the watts and the price each counted in hundredths.
const divisor = 60n * 1000n * 100n * 100n

export const electricityCost = (minutes: number, settings: Settings): Fraction =>
	fraction(
		BigInt(minutes) *
			toHundredths(settings.printerWatts) *
			toHundredths(settings.electricityYenPerKwh),
		divisor,
	)

// A job with no recorded minutes costs its filament alone.
export const jobCost = (record: PrintJobRecord, settings: Settings): Fraction =>
	add(
		filamentCost(record.filaments),
		Option.match(record.minutes, {
			onNone: () => zero,
			onSome: (minutes) => electricityCost(minutes, settings),
		}),
	)

export const withCosts = (record: PrintJobRecord, settings: Settings): PrintJobDetail =>
	new PrintJobDetail({
		...record,
		filamentCostYen: filamentCostYen(record.filaments),
		electricityCostYen: Option.map(record.minutes, (minutes) =>
			roundToYen(electricityCost(minutes, settings)),
		),
		totalCostYen: roundToYen(jobCost(record, settings)),
	})
