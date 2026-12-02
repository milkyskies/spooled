import { Option } from "effect"

// The stage numbers the printer reports, as Bambu Studio words them.
const stages: Readonly<Record<number, string>> = {
	0: "Printing",
	1: "Levelling the bed",
	2: "Heating the bed",
	3: "Sweeping the axes",
	4: "Changing filament",
	5: "Paused at a pause command",
	6: "Paused: filament ran out",
	7: "Heating the nozzle",
	8: "Calibrating the extrusion",
	9: "Scanning the bed surface",
	10: "Inspecting the first layer",
	11: "Identifying the build plate",
	12: "Calibrating the micro lidar",
	13: "Homing the toolhead",
	14: "Cleaning the nozzle tip",
	15: "Checking the nozzle temperature",
	16: "Paused by the user",
	17: "Paused: front cover fell",
	18: "Calibrating the micro lidar",
	19: "Calibrating the extrusion flow",
	20: "Paused: nozzle temperature fault",
	21: "Paused: bed temperature fault",
	22: "Unloading filament",
	23: "Paused: a skipped step",
	24: "Loading filament",
	25: "Calibrating motor noise",
	26: "Paused: the AMS was lost",
	27: "Paused: heat break fan too slow",
	28: "Paused: chamber temperature fault",
	29: "Cooling the chamber",
	30: "Paused by a G-code command",
	31: "Showing motor noise",
	32: "Paused: filament covers the nozzle",
	33: "Paused: cutter fault",
	34: "Paused: first layer fault",
	35: "Paused: nozzle clogged",
}

// The printer reports 255, or minus one, when it is in no stage.
const noStage = new Set([255, -1])

// None when the printer is in no stage. A number the table lacks is named as such, so the table can grow from the log.
export const stageWords = (stage: number): Option.Option<string> => {
	if (noStage.has(stage)) return Option.none()

	return Option.some(stages[stage] ?? `Working (stage ${stage})`)
}

export const isKnownStage = (stage: number) => noStage.has(stage) || stage in stages
