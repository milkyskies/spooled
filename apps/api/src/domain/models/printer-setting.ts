import { Schema } from "effect"

export const SpeedLevel = Schema.Literals(["silent", "standard", "sport", "ludicrous"]).annotate({
	description:
		"The printer's speed mode, as Bambu Studio's Device tab names it: silent (50 percent), standard (100), sport (124) or ludicrous (166).",
})
export type SpeedLevel = typeof SpeedLevel.Type

// The report numbers the modes from 1, in this order.
export const speedLevels: ReadonlyArray<SpeedLevel> = ["silent", "standard", "sport", "ludicrous"]

export const HeaterName = Schema.Literals(["left-nozzle", "right-nozzle", "bed", "chamber"])
export type HeaterName = typeof HeaterName.Type

export const FanName = Schema.Literals(["part", "left-aux", "right-aux", "exhaust"]).annotate({
	description:
		"part is the part cooling fan on the toolhead, left-aux and right-aux the auxiliary fans at the sides of the chamber, exhaust the chamber's exhaust fan.",
})
export type FanName = typeof FanName.Type

// The X2D's own limits, from the fab repository's printer notes. Studio's fields refuse more, and the printer clamps what gets through.
export const printerMaximumC: Readonly<Record<HeaterName, number>> = {
	"left-nozzle": 300,
	"right-nozzle": 300,
	bed: 120,
	chamber: 65,
}

export const heaterWords: Readonly<Record<HeaterName, string>> = {
	"left-nozzle": "left nozzle",
	"right-nozzle": "right nozzle",
	bed: "bed",
	chamber: "chamber",
}

export const fanWords: Readonly<Record<FanName, string>> = {
	part: "part cooling fan",
	"left-aux": "left auxiliary fan",
	"right-aux": "right auxiliary fan",
	exhaust: "exhaust fan",
}

export const speedWords: Readonly<Record<SpeedLevel, string>> = {
	silent: "Silent",
	standard: "Standard",
	sport: "Sport",
	ludicrous: "Ludicrous",
}

// Studio's fan control moves in steps of ten percent.
export const FanPercent = Schema.Int.check(
	Schema.isBetween({ minimum: 0, maximum: 100 }),
	Schema.isMultipleOf(10),
).annotate({ description: "A fan speed in percent: 0, 10, 20 and so on up to 100." })

export const TargetC = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 300 })).annotate({
	description:
		"The temperature to heat to in °C, a whole number. 0 turns the heater off. The printer allows at most 300 for a nozzle, 120 for the bed and 65 for the chamber.",
})
