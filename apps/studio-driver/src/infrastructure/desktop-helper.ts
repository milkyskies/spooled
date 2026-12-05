import { dirname, join } from "node:path"
import {
	type Cause,
	Context,
	Duration,
	Effect,
	Exit,
	Layer,
	Option,
	Queue,
	Ref,
	Schema,
	Scope,
	Semaphore,
	Stream,
} from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { DriverError } from "../domain/services/cua-driver"
import { LinuxConfig } from "./config"
import { killGrace } from "./run-process"

// The requests of linux/helper/studio_desktop.py. Coordinates are pixels of the window's client area at scale 1.
export type HelperRequest =
	| { readonly op: "app" }
	| { readonly op: "windows" }
	| { readonly op: "tree"; readonly window_id: number }
	| { readonly op: "press"; readonly window_id: number; readonly index: number }
	| { readonly op: "click"; readonly window_id: number; readonly x: number; readonly y: number }
	// With a window_id, the helper activates that window first. Without, the key goes to the window that has the focus.
	| { readonly op: "key"; readonly keys: ReadonlyArray<string>; readonly window_id?: number }
	| { readonly op: "type"; readonly text: string; readonly window_id?: number }
	| { readonly op: "screenshot"; readonly window_id: number }
	// With crop, the helper reads that region of the PNG enlarged by scale, and answers boxes in the whole PNG's pixels.
	| {
			readonly op: "ocr"
			readonly png: string
			readonly crop?: {
				readonly x: number
				readonly y: number
				readonly width: number
				readonly height: number
			}
			readonly scale?: number
	  }
	// Moves the window to the display's top left corner and sets its client size.
	| {
			readonly op: "fit"
			readonly window_id: number
			readonly width: number
			readonly height: number
	  }
	| { readonly op: "frames"; readonly title: string; readonly label: string }
	| { readonly op: "checkboxes"; readonly title: string }
	// Every window titled exactly title, whether or not _NET_CLIENT_LIST holds it.
	| { readonly op: "named"; readonly title: string }
	// Activates the window and rests the pointer at (10, 10) in it. Clicks nothing.
	| { readonly op: "reveal"; readonly window_id: number }
	// Clicks the window manager's close box of the window's title bar.
	| { readonly op: "close_box"; readonly window_id: number }
	| { readonly op: "toggle"; readonly title: string; readonly position: number }
	// Opens path[0], the main window's painted menu title, with the pointer, hovers each submenu and clicks the last item. Without click it answers { found } for every path, looked for in one opening, and closes the menu.
	| {
			readonly op: "menu"
			readonly window_id: number
			readonly path?: ReadonlyArray<string>
			readonly paths?: ReadonlyArray<ReadonlyArray<string>>
			readonly click: boolean
	  }

// One long-running helper process that speaks one JSON request and one JSON answer per line.
export class DesktopHelper extends Context.Service<
	DesktopHelper,
	{ readonly call: (request: HelperRequest) => Effect.Effect<unknown, DriverError> }
>()("DesktopHelper") {}

const Answer = Schema.Union([
	Schema.Struct({ ok: Schema.Literal(true), result: Schema.Unknown }),
	Schema.Struct({ ok: Schema.Literal(false), error: Schema.String }),
])

const decodeAnswer = Schema.decodeUnknownEffect(Schema.fromJsonString(Answer))

export const helperCall = <S extends Schema.Top>(request: HelperRequest, schema: S) =>
	DesktopHelper.use((helper) => helper.call(request)).pipe(
		Effect.flatMap((answer) =>
			Schema.decodeUnknownEffect(schema)(answer).pipe(
				Effect.mapError(
					(error) =>
						new DriverError({
							reason: `the desktop helper answered ${request.op} in an unexpected shape: ${error.message}`,
						}),
				),
			),
		),
	)

// RapidOCR loads its models on the first read, which takes a few seconds on ceres.
const answerWait = Duration.seconds(60)

type Session = {
	readonly scope: Scope.Closeable
	readonly input: Queue.Queue<Uint8Array, Cause.Done>
	readonly lines: Effect.Effect<string, DriverError>
}

const encoder = new TextEncoder()

const helperGone = (reason: string) => new DriverError({ reason: `the desktop helper ${reason}` })

export const DesktopHelperLive = Layer.effect(
	DesktopHelper,
	Effect.gen(function* () {
		const { helperPath, display, atspiApp } = yield* LinuxConfig
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
		const python = join(dirname(helperPath), ".venv", "bin", "python")
		const current = yield* Ref.make(Option.none<Session>())
		const lock = yield* Semaphore.make(1)

		const start = Effect.gen(function* () {
			const scope = yield* Scope.make()
			const input = yield* Queue.unbounded<Uint8Array, Cause.Done>()
			const handle = yield* spawner
				.spawn(
					ChildProcess.make(python, ["-I", helperPath], {
						stdin: { stream: Stream.fromQueue(input) },
						stderr: "inherit",
						env: { DISPLAY: display, STUDIO_ATSPI_APP: atspiApp },
						extendEnv: true,
						// Stopping a stuck helper closes its scope, and without this the close waits for the exit with no limit while the Studio lock is held.
						forceKillAfter: killGrace,
					}),
				)
				.pipe(Scope.provide(scope))
			const output = yield* Stream.toPull(handle.stdout).pipe(Scope.provide(scope))
			const decoder = new TextDecoder()
			const buffered = yield* Ref.make("")

			const nextLine: Effect.Effect<string, DriverError> = Effect.gen(function* () {
				const text = yield* Ref.get(buffered)
				const end = text.indexOf("\n")

				if (end >= 0) {
					yield* Ref.set(buffered, text.slice(end + 1))

					return text.slice(0, end)
				}

				const chunks = yield* output.pipe(
					Effect.mapError(() => helperGone("exited before it answered")),
				)

				yield* Ref.set(
					buffered,
					text + chunks.map((chunk) => decoder.decode(chunk, { stream: true })).join(""),
				)

				return yield* nextLine
			})

			return { scope, input, lines: nextLine } satisfies Session
		}).pipe(
			Effect.mapError((error) =>
				helperGone(`could not start from ${python} ${helperPath}: ${error.message}`),
			),
		)

		const stop = Ref.getAndSet(current, Option.none()).pipe(
			Effect.flatMap((session) =>
				Option.match(session, {
					onNone: () => Effect.void,
					onSome: (running) => Scope.close(running.scope, Exit.void),
				}),
			),
		)

		yield* Effect.addFinalizer(() => stop)

		// Takes the helper out of use at once and kills it in its own fiber, so a caller that was interrupted does not wait for the kill.
		const discard = Ref.getAndSet(current, Option.none()).pipe(
			Effect.flatMap((session) =>
				Option.match(session, {
					onNone: () => Effect.void,
					onSome: (running) =>
						Effect.forkDetach(Scope.close(running.scope, Exit.void)).pipe(Effect.asVoid),
				}),
			),
		)

		const session = Effect.gen(function* () {
			const running = yield* Ref.get(current)

			if (Option.isSome(running)) return running.value

			const started = yield* start

			yield* Ref.set(current, Option.some(started))

			return started
		})

		// A helper that answered wrongly or not at all may be stuck mid-answer, so it is replaced for the next request. An interrupted request is replaced too: its late answer would otherwise wait in the pipe and be read as the answer to the next request.
		const exchange = (request: HelperRequest) =>
			Effect.gen(function* () {
				const running = yield* session

				yield* Queue.offer(running.input, encoder.encode(`${JSON.stringify(request)}\n`))

				const line = yield* running.lines.pipe(
					Effect.timeoutOrElse({
						duration: answerWait,
						orElse: () =>
							Effect.fail(
								helperGone(`did not answer ${request.op} within ${Duration.format(answerWait)}`),
							),
					}),
				)

				return yield* decodeAnswer(line).pipe(
					Effect.mapError((error) => helperGone(`answered ${request.op} with ${error.message}`)),
				)
			}).pipe(Effect.onError(() => discard))

		const findsNoStudio = (request: HelperRequest, answer: typeof Answer.Type) =>
			request.op === "app" && answer.ok && answer.result === null

		// When the session unit restarts, it starts a new D-Bus and AT-SPI bus, and a helper started before keeps the old connection and never finds Studio again. So a helper that finds no Studio is replaced, and the new helper is asked once more before the answer stands.
		const exchangeFindingStudio = (request: HelperRequest) =>
			exchange(request).pipe(
				Effect.flatMap((answer) =>
					findsNoStudio(request, answer)
						? stop.pipe(
								Effect.andThen(exchange(request)),
								Effect.tap((again) => (findsNoStudio(request, again) ? stop : Effect.void)),
							)
						: Effect.succeed(answer),
				),
			)

		return DesktopHelper.of({
			call: (request) =>
				lock
					.withPermit(exchangeFindingStudio(request))
					.pipe(
						Effect.flatMap((answer) =>
							answer.ok
								? Effect.succeed(answer.result)
								: Effect.fail(new DriverError({ reason: `${request.op} failed: ${answer.error}` })),
						),
					),
		})
	}),
)
