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

// Studio asks about unsaved changes unless its config remembers an answer. "remembered" means BambuStudio.conf holds a save_project_choise, so Studio throws away unsaved changes in any project without asking. unknown when the config could not be read.
export const UnsavedPrompt = Schema.Literals(["asks", "remembered", "unknown"])
export type UnsavedPrompt = typeof UnsavedPrompt.Type

export const Health = Schema.Struct({
	// unknown when the check could not look, such as while a command holds Studio.
	studio: Schema.Literals(["running", "missing", "unknown"]),
	signedIn: Schema.Boolean,
	printer: Schema.OptionFromNullOr(Schema.String),
	controls: Controls,
	camera: CameraState,
	unsavedPrompt: UnsavedPrompt,
	// Why the check could not see Studio, when it could not. Null when every step worked.
	failure: Schema.OptionFromNullOr(Failure),
})
export type Health = typeof Health.Type
