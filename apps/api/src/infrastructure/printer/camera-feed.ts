import { type ChildProcessByStdio, spawn } from "node:child_process"
import type { Readable } from "node:stream"
import { Cause, Effect, Layer, Option, Queue, Redacted, Stream } from "effect"
import {
	CameraAccessRefused,
	CameraDecoderMissing,
	CameraLost,
	CameraOff,
} from "../../domain/models/camera-errors"
import {
	CameraFeed,
	CameraNotSetUpLive,
	type FeedProblem,
	SharedCameraLive,
} from "../../domain/services/camera"
import { PrinterConfig, type PrinterConnection } from "../config"
import { makeJpegSplitter } from "./jpeg-frames"

// Measured on our X2D on 2026-12-03: H.264 at 1920 by 1080 from LIVE555, upright.
export const cameraUrl = (host: string, accessCode: string) =>
	`rtsps://bblp:${encodeURIComponent(accessCode)}@${host}:322/streaming/live/1`

// Four pictures a second at 1280 wide is enough to see a corner lift and costs a phone about 1 Mbit/s. Homebrew ffmpeg 7.1 rejects tls_verify, and without it ffmpeg accepts the printer's own certificate.
export const ffmpegArguments = (url: string) => [
	"-hide_banner",
	"-loglevel",
	"error",
	"-rtsp_transport",
	"tcp",
	"-i",
	url,
	"-an",
	"-vf",
	"fps=4,scale=1280:-2",
	"-q:v",
	"6",
	"-c:v",
	"mjpeg",
	"-f",
	"image2pipe",
	"pipe:1",
]

// ffmpeg repeats the address with the access code in its errors, so the code is cut out before the text reaches a log or a viewer.
export const withoutSecret = (text: string, accessCode: string) =>
	text.replaceAll(encodeURIComponent(accessCode), "***").replaceAll(accessCode, "***")

export const problemFromFfmpeg = (errorText: string): FeedProblem => {
	if (/connection refused/iu.test(errorText)) return new CameraOff()
	if (/\b401\b|unauthorized/iu.test(errorText)) return new CameraAccessRefused()

	const lastLine = errorText.trim().split("\n").at(-1)?.trim()

	return new CameraLost({ reason: lastLine || "the decoder stopped" })
}

const errorTextLimit = 4000

type Feed = Queue.Queue<Uint8Array, FeedProblem | Cause.Done>

const relay = (
	child: ChildProcessByStdio<null, Readable, Readable>,
	queue: Feed,
	accessCode: string,
) => {
	const split = makeJpegSplitter()
	let errorText = ""

	const stop = (problem: FeedProblem) => Queue.failCauseUnsafe(queue, Cause.fail(problem))

	child.stdout.on("data", (chunk: Uint8Array) => {
		for (const picture of split(chunk)) Queue.offerUnsafe(queue, picture)
	})
	child.stderr.on("data", (chunk: Uint8Array) => {
		errorText = (errorText + Buffer.from(chunk).toString("utf8")).slice(-errorTextLimit)
	})
	child.on("error", (error: NodeJS.ErrnoException) =>
		stop(
			error.code === "ENOENT"
				? new CameraDecoderMissing()
				: new CameraLost({ reason: withoutSecret(error.message, accessCode) }),
		),
	)
	child.on("close", () => stop(problemFromFfmpeg(withoutSecret(errorText, accessCode))))
}

const ffmpegFeed = (connection: PrinterConnection) => {
	const accessCode = Redacted.value(connection.accessCode)
	const url = cameraUrl(connection.host, accessCode)

	return Stream.callback<Uint8Array, FeedProblem>(
		(queue) =>
			Effect.acquireRelease(
				Effect.sync(() =>
					spawn("ffmpeg", ffmpegArguments(url), { stdio: ["ignore", "pipe", "pipe"] }),
				),
				(child) => Effect.sync(() => child.kill("SIGKILL")),
			).pipe(Effect.flatMap((child) => Effect.sync(() => relay(child, queue, accessCode)))),
		{ bufferSize: 4, strategy: "sliding" },
	)
}

export const ffmpegCameraFeedLive = (connection: PrinterConnection) =>
	Layer.succeed(CameraFeed, CameraFeed.of({ open: ffmpegFeed(connection) }))

export const CameraLive = Layer.unwrap(
	Effect.gen(function* () {
		const connection = yield* PrinterConfig

		if (Option.isNone(connection)) return CameraNotSetUpLive

		return SharedCameraLive.pipe(Layer.provide(ffmpegCameraFeedLive(connection.value)))
	}),
)
