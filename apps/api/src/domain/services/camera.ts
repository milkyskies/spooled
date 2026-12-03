import {
	Cause,
	Context,
	DateTime,
	Effect,
	Fiber,
	Layer,
	Option,
	Queue,
	Semaphore,
	Stream,
} from "effect"
import {
	type CameraAccessRefused,
	CameraBusy,
	type CameraDecoderMissing,
	CameraLost,
	CameraNotSetUp,
	type CameraOff,
	type CameraProblem,
} from "../models/camera-errors"

export type CameraFrame = {
	// One JPEG picture.
	readonly bytes: Uint8Array
	readonly takenAt: Date
}

export type FeedProblem = CameraOff | CameraAccessRefused | CameraDecoderMissing | CameraLost

// The printer allows one camera connection at a time, so only the shared Camera below opens this feed.
export class CameraFeed extends Context.Service<
	CameraFeed,
	{
		// One connection to the camera for as long as the stream runs. Each element is one JPEG picture.
		readonly open: Stream.Stream<Uint8Array, FeedProblem>
	}
>()("CameraFeed") {}

export class Camera extends Context.Service<
	Camera,
	{
		// The newest picture of a connection that is already open, otherwise the first picture of a new one.
		readonly still: Effect.Effect<CameraFrame, CameraProblem>
		// Fails before any video when the camera gives no first picture, so the caller can answer with the reason.
		readonly watch: Effect.Effect<Stream.Stream<CameraFrame, CameraProblem>, CameraProblem>
	}
>()("Camera") {}

// Measured on our X2D on 2026-12-03: while another app holds the camera, the stream opens and sends nothing.
export const pictureWait = "15 seconds"

export const lingerAfterLastViewer = "5 seconds"

type Viewer = Queue.Queue<CameraFrame, CameraProblem>

type Connection = {
	readonly viewers: Set<Viewer>
	latest: Option.Option<CameraFrame>
	closing: Option.Option<Fiber.Fiber<void>>
	feed: Option.Option<Fiber.Fiber<void>>
}

// Newer pictures replace ones a slow viewer has not taken yet.
const viewerBacklog = 2

export const makeSharedCamera = Effect.gen(function* () {
	const feed = yield* CameraFeed
	const scope = yield* Effect.scope
	const lock = yield* Semaphore.make(1)
	let current: Option.Option<Connection> = Option.none()

	const isCurrent = (connection: Connection) =>
		Option.exists(current, (open) => open === connection)

	const end = (connection: Connection, problem: CameraProblem) =>
		lock
			.withPermit(
				Effect.sync(() => {
					if (isCurrent(connection)) current = Option.none()

					for (const viewer of connection.viewers)
						Queue.failCauseUnsafe(viewer, Cause.fail(problem))
				}),
			)
			.pipe(Effect.andThen(Effect.logInfo("the camera connection ended", problem.message)))

	const run = (connection: Connection) => {
		let pictured = false

		return feed.open.pipe(
			Stream.timeoutOrElse({
				duration: pictureWait,
				orElse: () =>
					Stream.fail(
						pictured ? new CameraLost({ reason: "no picture for 15 seconds" }) : new CameraBusy(),
					),
			}),
			Stream.runForEach((bytes) =>
				DateTime.nowAsDate.pipe(
					Effect.flatMap((takenAt) =>
						Effect.sync(() => {
							const frame = { bytes, takenAt }
							pictured = true
							connection.latest = Option.some(frame)

							for (const viewer of connection.viewers) Queue.offerUnsafe(viewer, frame)
						}),
					),
				),
			),
			Effect.andThen(Effect.fail(new CameraLost({ reason: "the stream ended" }))),
			Effect.catch((problem) => end(connection, problem)),
		)
	}

	const open = Effect.gen(function* () {
		const connection: Connection = {
			viewers: new Set(),
			latest: Option.none(),
			closing: Option.none(),
			feed: Option.none(),
		}
		connection.feed = Option.some(yield* Effect.forkIn(run(connection), scope))
		current = Option.some(connection)

		return connection
	})

	const close = (connection: Connection) =>
		lock.withPermit(
			Effect.gen(function* () {
				if (!isCurrent(connection) || connection.viewers.size > 0) return

				current = Option.none()

				if (Option.isSome(connection.feed)) yield* Fiber.interrupt(connection.feed.value)
			}),
		)

	const join = Effect.acquireRelease(
		lock.withPermit(
			Effect.gen(function* () {
				const viewer = yield* Queue.sliding<CameraFrame, CameraProblem>(viewerBacklog)
				const connection = Option.isSome(current) ? current.value : yield* open

				if (Option.isSome(connection.closing)) {
					yield* Fiber.interrupt(connection.closing.value)
					connection.closing = Option.none()
				}

				connection.viewers.add(viewer)

				if (Option.isSome(connection.latest)) Queue.offerUnsafe(viewer, connection.latest.value)

				return { connection, viewer }
			}),
		),
		({ connection, viewer }) =>
			lock.withPermit(
				Effect.gen(function* () {
					connection.viewers.delete(viewer)

					if (connection.viewers.size > 0 || !isCurrent(connection)) return

					const closing = yield* Effect.forkIn(
						Effect.sleep(lingerAfterLastViewer).pipe(Effect.andThen(close(connection))),
						scope,
					)
					connection.closing = Option.some(closing)
				}),
			),
	)

	const still = Effect.scoped(join.pipe(Effect.flatMap(({ viewer }) => Queue.take(viewer))))

	const live = Stream.unwrap(join.pipe(Effect.map(({ viewer }) => Stream.fromQueue(viewer))))

	return Camera.of({ still, watch: Effect.as(still, live) })
})

export const SharedCameraLive = Layer.effect(Camera, makeSharedCamera)

export const CameraNotSetUpLive = Layer.succeed(
	Camera,
	Camera.of({
		still: Effect.fail(new CameraNotSetUp()),
		watch: Effect.fail(new CameraNotSetUp()),
	}),
)
