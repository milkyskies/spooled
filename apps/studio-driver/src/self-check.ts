import { BunRuntime } from "@effect/platform-bun"
import { Console, Effect, Schema } from "effect"
import { checkStudio } from "./application/use-case/check-studio"
import { Health } from "./domain/models/health"
import { StudioLive } from "./studio-live"

// Runs the same check as GET /health once, prints it, and exits 1 when Studio or any control is missing, so a scheduler can alert on the exit code.
const program = Effect.gen(function* () {
	const health = yield* checkStudio
	const missing = Object.entries(health.controls).flatMap(([name, presence]) =>
		presence === "missing" ? [name] : [],
	)

	yield* Console.log(JSON.stringify(yield* Schema.encodeEffect(Health)(health), null, "\t"))

	if (health.studio === "missing") return yield* Effect.fail("Bambu Studio is not running")

	if (missing.length > 0) return yield* Effect.fail(`Controls missing: ${missing.join(", ")}`)
})

program.pipe(Effect.provide(StudioLive), BunRuntime.runMain)
