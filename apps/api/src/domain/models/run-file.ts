import { Schema } from "effect"
import { PlateVersionId } from "./plate-version"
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

// A run's file is fetched at most this many times.
export const maxRunFileAttempts = 3

// What became of the file of a print started outside spooled. saving: not saved yet. from-version: saved, and its model is on a plate version, which it joined. not-from-plate: saved, and its model is on no plate. no-file: it will not be saved.
export const OutsideFile = Schema.Literals(["saving", "from-version", "not-from-plate", "no-file"])
export type OutsideFile = typeof OutsideFile.Type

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
	// The plate version whose model the file holds. None when no version has that model, so the print came from no plate.
	plateVersionId: Schema.OptionFromNullOr(PlateVersionId),
	// Empty when the file holds more than one plate, because the run names its plate only when it ends.
	filaments: Schema.Array(RunFileFilament),
	seconds: Schema.OptionFromNullOr(Schema.Int),
	attempts: Schema.Int,
	failure: Schema.OptionFromNullOr(CloudFileFailure),
})
export type RunFile = typeof RunFile.Type
