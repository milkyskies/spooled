import type { CameraProblem } from "@/models/camera"

// The owner chose the busy and off wording on 2026-12-03. "LAN Only Liveview" is the switch's name on the X2D's touchscreen.
export const cameraProblemText: Record<CameraProblem, string> = {
	off: "The camera is off on the printer. Turn on LAN Only Liveview in the printer's network settings.",
	busy: "The camera is busy. Close the camera in Bambu Handy or Bambu Studio to watch it here.",
	accessRefused: "The printer did not accept the access code.",
	decoderMissing: "The server cannot decode the camera picture.",
	notSetUp: "The server has no printer to watch.",
	lost: "The camera connection was lost.",
}

// The owner asked for a button to try a busy camera again and for none on a switched-off camera. The camera button checks every problem again when tapped.
export const offersRetry = (problem: CameraProblem) => problem === "busy" || problem === "lost"
