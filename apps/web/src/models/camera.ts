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

const problemByTag: Record<string, CameraProblem> = {
	CameraOff: "off",
	CameraBusy: "busy",
	CameraAccessRefused: "accessRefused",
	CameraDecoderMissing: "decoderMissing",
	CameraNotSetUp: "notSetUp",
	CameraLost: "lost",
}

const hasTag = (body: unknown): body is { _tag: string } =>
	typeof body === "object" && body !== null && "_tag" in body && typeof body._tag === "string"

export const cameraProblemOf = (body: unknown): CameraProblem =>
	(hasTag(body) ? problemByTag[body._tag] : undefined) ?? "lost"

export class CameraRefused extends Error {
	override readonly name = "CameraRefused"

	constructor(readonly problem: CameraProblem) {
		super(`The camera gave no picture: ${problem}`)
	}
}
