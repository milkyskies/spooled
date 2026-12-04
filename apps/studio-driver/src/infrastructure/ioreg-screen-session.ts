import { Duration, Effect, Layer } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { DriverError } from "../domain/services/cua-driver"
import { ScreenSession } from "../domain/services/screen-session"
import { runProcess } from "./run-process"

// The console user's session in ioreg's root entry carries the lock flag that CGSessionCopyCurrentDictionary reports.
export const screenIsLocked = (ioregOutput: string) =>
	/"CGSSessionScreenIsLocked"\s*=\s*Yes/u.test(ioregOutput)

export const IoregScreenSessionLive = Layer.effect(
	ScreenSession,
	Effect.gen(function* () {
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

		return ScreenSession.of({
			isLocked: runProcess("/usr/sbin/ioreg", ["-n", "Root", "-d1"], Duration.seconds(5)).pipe(
				Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
				Effect.flatMap((output) =>
					output.exitCode === 0
						? Effect.succeed(screenIsLocked(output.stdout))
						: Effect.fail(new DriverError({ reason: `ioreg failed: ${output.stderr.trim()}` })),
				),
			),
		})
	}),
)
