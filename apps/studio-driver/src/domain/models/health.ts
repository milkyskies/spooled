import { Schema } from "effect"
import { Failure } from "./failure"

export const ControlPresence = Schema.Literals(["found", "missing"])
export type ControlPresence = typeof ControlPresence.Type

export const Controls = Schema.Struct({
	pause: ControlPresence,
	resume: ControlPresence,
	stop: ControlPresence,
	print: ControlPresence,
	presets: ControlPresence,
	slots: ControlPresence,
	fan: ControlPresence,
	speed: ControlPresence,
	// found when all four temperature fields show: both nozzles, the bed and the chamber.
	temperatures: ControlPresence,
	load: ControlPresence,
	unload: ControlPresence,
})
export type Controls = typeof Controls.Type

// Studio's Camera panel holds the printer's camera while it plays, and the printer then answers spooled's own camera busy.
export const CameraState = Schema.Literals(["stopped", "playing", "unknown"])
export type CameraState = typeof CameraState.Type

export const Health = Schema.Struct({
	studio: Schema.Literals(["running", "missing"]),
	signedIn: Schema.Boolean,
	printer: Schema.OptionFromNullOr(Schema.String),
	controls: Controls,
	camera: CameraState,
	// Why the check could not see Studio, when it could not. Null when every step worked.
	failure: Schema.OptionFromNullOr(Failure),
})
export type Health = typeof Health.Type
