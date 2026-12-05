import { Schema } from "effect"
import { SlicedFileId } from "./sliced-file"
import { Grams } from "./values"

// Why the file of a run could not be saved. The phrase names the kind of failure and never the link, because the link is signed.
export const CloudFileFailure = Schema.Literals([
	"login",
	"gone",
	"http",
	"timeout",
	"too-large",
	"network",
	"not-sliced",
])
export type CloudFileFailure = typeof CloudFileFailure.Type

export const RunFileFilament = Schema.Struct({
	type: Schema.String,
	colour: Schema.String,
	grams: Grams,
})
export type RunFileFilament = typeof RunFileFilament.Type

// The file a run started outside spooled printed, saved while the run was on the printer. The run is named by the moment it was first seen.
export const RunFile = Schema.Struct({
	firstSeenAt: Schema.Date,
	slicedFileId: Schema.OptionFromNullOr(SlicedFileId),
	// Empty when the file holds more than one plate, because the run names its plate only when it ends.
	filaments: Schema.Array(RunFileFilament),
	seconds: Schema.OptionFromNullOr(Schema.Int),
	attempts: Schema.Int,
	failure: Schema.OptionFromNullOr(CloudFileFailure),
})
export type RunFile = typeof RunFile.Type
