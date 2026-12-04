import { Option, Result } from "effect"
import {
	blankReading,
	type Heater,
	type Nozzle,
	type PrinterDetails,
	PrinterReading,
	type PrinterState,
} from "../models/live-printer-status"
import type { PrinterStatus, ReportedNozzle } from "../models/printer-report"
import { type FanName, speedLevels } from "../models/printer-setting"
import { knownStart, type PrintTracker } from "./print-tracker"
import { printedPlateName } from "./printed-plate-name"
import { faultsOf } from "./printer-faults"
import { stageWords } from "./printer-stage"
import { isUsedTray, slotOfTray } from "./spool-of-tray"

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

const nozzleOf = (reported: ReportedNozzle | undefined): Option.Option<Nozzle> =>
	Option.fromNullishOr(reported).pipe(
		Option.map(({ current, target, trayCode }) => ({
			current,
			target: Option.some(target),
			slot: Option.fromNullishOr(trayCode).pipe(
				Option.filter(isUsedTray),
				Option.flatMap((code) => Result.getSuccess(slotOfTray(code))),
			),
		})),
	)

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
		plate: printedPlateName(Option.fromNullishOr(latest.subtaskName)),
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
