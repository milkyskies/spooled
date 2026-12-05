import { Option, Result } from "effect"
import type { NozzlePosition } from "../models/fitted-position"
import {
	blankReading,
	type Heater,
	type NozzleFeed,
	type PrinterDetails,
	PrinterReading,
	type PrinterState,
} from "../models/live-printer-status"
import type { PrinterStatus, ReportedNozzle } from "../models/printer-report"
import { type FanName, speedLevels } from "../models/printer-setting"
import type { SlotName } from "../models/printer-slot"
import { knownStart, type PrintTracker } from "./print-tracker"
import { printedPlateName } from "./printed-plate-name"
import { faultsOf } from "./printer-faults"
import { stageWords } from "./printer-stage"
import { slotOfTray } from "./spool-of-tray"

const stateOf = (gcodeState: string | undefined): PrinterState => {
	switch (gcodeState) {
		case "PREPARE":
		case "SLICING":
		case "RUNNING":
			return "printing"
		case "PAUSE":
			return "paused"
		case "FINISH":
			return "finished"
		case "FAILED":
			return "failed"
		case "IDLE":
			return "idle"
		default:
			return "offline"
	}
}

const heaterOf = (current: number | undefined, target: number | undefined): Option.Option<Heater> =>
	Option.fromNullishOr(current).pipe(
		Option.map((reached) => ({ current: reached, target: Option.fromNullishOr(target) })),
	)

const fanOf = (id: FanName, name: string, percent: number | undefined) =>
	percent === undefined ? [] : [{ id, name, percent }]

const nozzleOf = (reported: ReportedNozzle | undefined): Option.Option<Heater> =>
	Option.fromNullishOr(reported).pipe(
		Option.map(({ current, target }) => ({ current, target: Option.some(target) })),
	)

// A nozzle counts once the printer said whether filament is in it. Filament from a tray spooled cannot name shows as no slot.
const feedOf = (
	nozzle: NozzlePosition,
	loaded: boolean | undefined,
	tray: number | undefined,
): ReadonlyArray<NozzleFeed> => {
	if (loaded === undefined) return []

	const slot: Option.Option<SlotName> =
		loaded && tray !== undefined ? Result.getSuccess(slotOfTray(tray)) : Option.none()

	return [{ nozzle, slot }]
}

export const feedsOf = (latest: PrinterStatus): ReadonlyArray<NozzleFeed> => [
	...feedOf("left-nozzle", latest.leftNozzleLoaded, latest.leftNozzleTray),
	...feedOf("right-nozzle", latest.rightNozzleLoaded, latest.rightNozzleTray),
]

// A stage left over from the last print says nothing once the printer rests.
const resting = (state: PrinterState) => state === "idle" || state === "finished"

export const detailsOf = (latest: PrinterStatus, state: PrinterState): PrinterDetails => ({
	stage: resting(state)
		? Option.none()
		: Option.fromNullishOr(latest.stage).pipe(Option.flatMap(stageWords)),
	nozzle: heaterOf(latest.nozzleTemp, latest.nozzleTarget),
	bed: heaterOf(latest.bedTemp, latest.bedTarget),
	chamber: heaterOf(latest.chamberTemp, latest.chamberTarget),
	leftNozzle: nozzleOf(latest.leftNozzle),
	rightNozzle: nozzleOf(latest.rightNozzle),
	doorOpen: Option.fromNullishOr(latest.doorOpen),
	fans: [
		...fanOf("part", "Part cooling", latest.partFan),
		...fanOf("left-aux", "Left auxiliary", latest.leftAuxFan),
		...fanOf("right-aux", "Right auxiliary", latest.rightAuxFan),
		...fanOf("exhaust", "Exhaust", latest.exhaustFan),
	],
	speed: Option.fromNullishOr(speedLevels[(latest.speedLevel ?? 0) - 1]),
	feeds: feedsOf(latest),
})

// What the printer is doing, as far as a connected tracker knows.
export const readingOf = ({
	unseen,
	latest,
	run,
	ended,
	reportedAt: updatedAt,
}: PrintTracker): PrinterReading => {
	// The fields kept from an earlier connection may be out of date until the printer states them again.
	const state = unseen ? "offline" : stateOf(latest.gcodeState)
	const faults = unseen ? [] : faultsOf(latest)

	if (state === "offline") return blankReading({ connected: true, state, updatedAt, faults })

	if (state === "idle") {
		return blankReading({
			connected: true,
			state,
			updatedAt,
			faults,
			details: detailsOf(latest, state),
		})
	}

	return new PrinterReading({
		...detailsOf(latest, state),
		connected: true,
		state,
		updatedAt,
		faults,
		// A run spooled started is shown under its plate's name, whatever the printer calls the file.
		plate: Option.orElse(run, () => ended).pipe(
			Option.flatMap(({ startLink }) => startLink),
			Option.map(({ plateName }): string => plateName),
			Option.orElse(() => printedPlateName(Option.fromNullishOr(latest.subtaskName))),
		),
		progressPercent: Option.fromNullishOr(latest.progress),
		remainingMinutes: Option.fromNullishOr(latest.remainingMinutes),
		layer: Option.fromNullishOr(latest.layer),
		totalLayers: Option.fromNullishOr(latest.totalLayers),
		plateNumber: Option.fromNullishOr(latest.plateIndex).pipe(
			Option.filter((plate) => Number.isInteger(plate) && plate >= 1),
		),
		skippedObjects: latest.skippedObjects ?? [],
		// A run not yet known to be the print on the printer lends it no start.
		startedAt: Option.orElse(run, () => ended).pipe(
			Option.filter((current) => current.continuity._tag !== "Unconfirmed"),
			Option.flatMap(knownStart),
		),
	})
}
