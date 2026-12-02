import { Data, Option } from "effect"
import { cancelCodes, type PrintTracker } from "./print-tracker"
import { printedPlateName } from "./printed-plate-name"

// What the printer's latest report says about an error.
export type ProblemReading = Data.TaggedEnum<{
	// Nothing since this connection began says whether an error is listed.
	Unknown: object
	Clear: object
	Listed: {
		readonly code: number
		// True when the printer has paused with the error, which is when the owner is needed.
		readonly stopped: boolean
		readonly plate: Option.Option<string>
	}
}>
export const ProblemReading = Data.taggedEnum<ProblemReading>()

export const problemReading = ({ unseen, latest }: PrintTracker): ProblemReading => {
	const code = latest.printError

	if (unseen || code === undefined) return ProblemReading.Unknown()

	// A cancel is the owner's own doing.
	if (code === 0 || cancelCodes.has(code)) return ProblemReading.Clear()

	return ProblemReading.Listed({
		code,
		stopped: latest.gcodeState === "PAUSE",
		plate: printedPlateName(Option.fromNullishOr(latest.subtaskName)),
	})
}
