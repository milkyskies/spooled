import { Effect, Stream } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { takeCameraStill } from "../../application/use-case/take-camera-still"
import { watchCamera } from "../../application/use-case/watch-camera"
import type { CameraFrame } from "../../domain/services/camera"
import { Api } from "./api"

const boundary = "picture"

const encoder = new TextEncoder()

const part = (frame: CameraFrame): Uint8Array => {
	const head = encoder.encode(
		[
			`--${boundary}`,
			"Content-Type: image/jpeg",
			`Content-Length: ${frame.bytes.length}`,
			`X-Taken-At: ${frame.takenAt.toISOString()}`,
			"",
			"",
		].join("\r\n"),
	)
	const whole = new Uint8Array(head.length + frame.bytes.length + 2)
	whole.set(head)
	whole.set(frame.bytes, head.length)
	whole.set(encoder.encode("\r\n"), head.length + frame.bytes.length)

	return whole
}

const noStore = { "cache-control": "no-store", "x-content-type-options": "nosniff" }

export const CameraHandlersLive = HttpApiBuilder.group(Api, "camera", (handlers) =>
	handlers
		.handle("takeCameraStill", () =>
			takeCameraStill().pipe(
				Effect.map((frame) =>
					HttpServerResponse.uint8Array(frame.bytes, {
						contentType: "image/jpeg",
						headers: { ...noStore, "x-taken-at": frame.takenAt.toISOString() },
					}),
				),
			),
		)
		.handle("watchCamera", () =>
			watchCamera().pipe(
				Effect.map((video) =>
					HttpServerResponse.stream(
						// A camera that stops mid-video ends the response, which the phone shows as a lost connection.
						video.pipe(
							Stream.map(part),
							Stream.catchCause(() => Stream.empty),
						),
						{
							contentType: `multipart/x-mixed-replace; boundary=${boundary}`,
							headers: noStore,
						},
					),
				),
			),
		),
)
