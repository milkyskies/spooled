import { Effect, type Stream } from "effect"
import type { CameraProblem } from "../../domain/models/camera-errors"
import { Camera, type CameraFrame } from "../../domain/services/camera"

export const watchCamera = (): Effect.Effect<
	Stream.Stream<CameraFrame, CameraProblem>,
	CameraProblem,
	Camera
> =>
	Effect.gen(function* () {
		const camera = yield* Camera

		return yield* camera.watch
	}).pipe(Effect.withSpan("watchCamera"))
