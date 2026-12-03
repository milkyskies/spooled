import type { Failure } from "@/models/failure"

export type CameraProblem =
	| "off"
	| "busy"
	| "accessRefused"
	| "decoderMissing"
	| "notSetUp"
	| "lost"

export interface CameraPicture {
	readonly blob: Blob
	readonly takenAt: Date
}

const problemByKind: Record<string, CameraProblem> = {
	CameraOff: "off",
	CameraBusy: "busy",
	CameraAccessRefused: "accessRefused",
	CameraDecoderMissing: "decoderMissing",
	CameraNotSetUp: "notSetUp",
	CameraLost: "lost",
}

export const cameraProblemOf = (failure: Failure): CameraProblem =>
	problemByKind[failure.kind] ?? "lost"
