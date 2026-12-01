import { Data } from "effect"

// How well the moment a run on the printer started is known.
export type RunStart = Data.TaggedEnum<{
	// spooled watched the printer go from rest into the run.
	Seen: { readonly at: Date }
	// spooled joined the run partway, and the printer gave its start time on its own clock.
	Reported: { readonly at: Date }
	Unknown: object
}>
export const RunStart = Data.taggedEnum<RunStart>()
