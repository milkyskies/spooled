import { Schema } from "effect"

// Measured on our X2D on 2026-12-03: with the switch off, port 322 refuses the connection.
export class CameraOff extends Schema.TaggedError<CameraOff>()("CameraOff", {}) {
	override get message() {
		return "The camera is off on the printer. Turn on LAN Only Liveview in the printer's network settings."
	}
}

// Measured on our X2D on 2026-12-03: while Bambu Handy shows the camera, the stream opens and sends no picture.
export class CameraBusy extends Schema.TaggedError<CameraBusy>()("CameraBusy", {}) {
	override get message() {
		return "The camera is busy. Close the camera in Bambu Handy or Bambu Studio to watch it here."
	}
}

export class CameraAccessRefused extends Schema.TaggedError<CameraAccessRefused>()(
	"CameraAccessRefused",
	{},
) {
	override get message() {
		return "The printer did not accept the access code."
	}
}

export class CameraDecoderMissing extends Schema.TaggedError<CameraDecoderMissing>()(
	"CameraDecoderMissing",
	{},
) {
	override get message() {
		return "The server cannot decode the camera picture."
	}
}

export class CameraNotSetUp extends Schema.TaggedError<CameraNotSetUp>()("CameraNotSetUp", {}) {
	override get message() {
		return "The server has no printer to watch. PRINTER_HOST, PRINTER_SERIAL and PRINTER_ACCESS_CODE turn the camera on."
	}
}

export class CameraLost extends Schema.TaggedError<CameraLost>()("CameraLost", {
	reason: Schema.String,
}) {
	override get message() {
		return `The camera stopped sending pictures: ${this.reason}`
	}
}

export type CameraProblem =
	| CameraOff
	| CameraBusy
	| CameraAccessRefused
	| CameraDecoderMissing
	| CameraNotSetUp
	| CameraLost
