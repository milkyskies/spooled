import { Option } from "effect"
import { blankReading, PrinterReading, type PrinterState } from "../models/live-printer-status"
import { knownStart, type PrintTracker } from "./print-tracker"
import { printedPlateName } from "./printed-plate-name"
import { faultsOf } from "./printer-faults"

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

	if (state === "offline" || state === "idle") {
		return blankReading({ connected: true, state, updatedAt, faults })
	}

	return new PrinterReading({
		connected: true,
		state,
		updatedAt,
		faults,
		plate: printedPlateName(Option.fromNullishOr(latest.subtaskName)),
		progressPercent: Option.fromNullishOr(latest.progress),
		remainingMinutes: Option.fromNullishOr(latest.remainingMinutes),
		layer: Option.fromNullishOr(latest.layer),
		totalLayers: Option.fromNullishOr(latest.totalLayers),
		// A run not yet known to be the print on the printer lends it no start.
		startedAt: Option.orElse(run, () => ended).pipe(
			Option.filter((current) => current.continuity._tag !== "Unconfirmed"),
			Option.flatMap(knownStart),
		),
	})
}
