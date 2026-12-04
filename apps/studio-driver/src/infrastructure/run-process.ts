import { basename } from "node:path"
import { Duration, Effect, Fiber, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { DriverError } from "../domain/services/cua-driver"

export type ProcessOutput = {
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number
}

// Without forceKillAfter, Effect's cleanup sends SIGTERM and waits for the child to exit with no time limit, so a child that ignores SIGTERM held the Studio lock until the driver restarted.
export const killGrace = Duration.seconds(1)

// Stream.decodeText hands Bun's TextDecoder an options value it rejects, so the bytes are joined and decoded once.
const readText = <E>(stream: Stream.Stream<Uint8Array, E>) =>
	Stream.runCollect(stream).pipe(Effect.map((chunks) => Buffer.concat(chunks).toString("utf8")))

const collect = (program: string, args: ReadonlyArray<string>) =>
	Effect.scoped(
		Effect.gen(function* () {
			const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
			const handle = yield* spawner.spawn(
				ChildProcess.make(program, args, { forceKillAfter: killGrace }),
			)
			const [stdout, stderr, exitCode] = yield* Effect.all(
				[readText(handle.stdout), readText(handle.stderr), handle.exitCode],
				{ concurrency: "unbounded" },
			)

			return { stdout, stderr, exitCode: Number(exitCode) } satisfies ProcessOutput
		}),
	).pipe(
		Effect.mapError(
			(error) => new DriverError({ reason: `${program} could not run: ${error.message}` }),
		),
	)

// The child runs in its own fiber and is killed there, so neither the limit nor an interruption of the caller waits for the kill to finish.
export const runProcess = (
	program: string,
	args: ReadonlyArray<string>,
	limit: Duration.Duration,
) =>
	Effect.gen(function* () {
		const run = yield* Effect.forkDetach(collect(program, args))

		return yield* Fiber.join(run).pipe(
			Effect.timeoutOrElse({
				duration: limit,
				orElse: () =>
					Effect.fail(
						new DriverError({
							reason: `${basename(program)} ${args[0] ?? ""} did not finish within ${Duration.toSeconds(limit)} seconds, so the driver killed it`,
						}),
					),
			}),
			Effect.ensuring(Effect.forkDetach(Fiber.interrupt(run))),
		)
	})
