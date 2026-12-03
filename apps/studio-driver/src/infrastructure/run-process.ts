import { Effect, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { DriverError } from "../domain/services/cua-driver"

export type ProcessOutput = {
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number
}

// Stream.decodeText hands Bun's TextDecoder an options value it rejects, so the bytes are joined and decoded once.
const readText = <E>(stream: Stream.Stream<Uint8Array, E>) =>
	Stream.runCollect(stream).pipe(Effect.map((chunks) => Buffer.concat(chunks).toString("utf8")))

export const runProcess = (program: string, args: ReadonlyArray<string>) =>
	Effect.scoped(
		Effect.gen(function* () {
			const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
			const handle = yield* spawner.spawn(ChildProcess.make(program, args))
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
