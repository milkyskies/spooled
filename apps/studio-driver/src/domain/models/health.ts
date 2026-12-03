import { Schema } from "effect"

export const ControlPresence = Schema.Literals(["found", "missing"])
export type ControlPresence = typeof ControlPresence.Type

export const Controls = Schema.Struct({
	pause: ControlPresence,
	resume: ControlPresence,
	stop: ControlPresence,
	lamp: ControlPresence,
})
export type Controls = typeof Controls.Type

export const Health = Schema.Struct({
	studio: Schema.Literals(["running", "missing"]),
	signedIn: Schema.Boolean,
	printer: Schema.OptionFromNullOr(Schema.String),
	controls: Controls,
})
export type Health = typeof Health.Type
