import { Effect } from "effect"
import type { CameraProblem } from "../../domain/models/camera-errors"
import { Camera, type CameraFrame } from "../../domain/services/camera"

export const takeCameraStill = (): Effect.Effect<CameraFrame, CameraProblem, Camera> =>
	Effect.gen(function* () {
		const camera = yield* Camera

		return yield* camera.still
	}).pipe(Effect.withSpan("takeCameraStill"))
