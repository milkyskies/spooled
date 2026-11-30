import { Schema } from "effect"

export const ReadinessCheckKind = Schema.Literals([
	"slice",
	"setup",
	"temperatures",
	"filament",
	"tested",
	"tasks",
]).annotate({
	description:
		"slice: sliced from the current files, with no filament of the plate changed in spooled since. setup: the fitted nozzles and build plate are the ones it was sliced for. temperatures: each filament prints inside its limits. filament: one spool of each filament holds enough. tested: each filament has a passed current test on what is fitted. tasks: no open task is needed before the plate.",
})
export type ReadinessCheckKind = typeof ReadinessCheckKind.Type

export const ReadinessState = Schema.Literals(["pass", "fail", "unknown"]).annotate({
	description: "unknown means spooled cannot tell, which does not pass.",
})
export type ReadinessState = typeof ReadinessState.Type

export const ReadinessCheck = Schema.Struct({
	kind: ReadinessCheckKind,
	state: ReadinessState,
	detail: Schema.OptionFromNullOr(Schema.String).annotate({
		description: "Why the check does not pass, in words for the owner. Null when it passes.",
	}),
})
export type ReadinessCheck = typeof ReadinessCheck.Type

export const Readiness = Schema.Struct({
	ready: Schema.Boolean.annotate({ description: "True when every check passes." }),
	checks: Schema.Array(ReadinessCheck),
})
export type Readiness = typeof Readiness.Type
