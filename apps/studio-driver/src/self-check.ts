import { BunRuntime } from "@effect/platform-bun"
import { Console, Effect, Option, Schema } from "effect"
import { checkStudio } from "./application/use-case/check-studio"
import { Health } from "./domain/models/health"
import { StudioLive } from "./studio-live"

// Runs the same check as GET /health once, prints it, and exits 1 when the check failed, Studio or any control is missing, or the Camera panel keeps playing, so a scheduler can alert on the exit code.
const program = Effect.gen(function* () {
	const health = yield* checkStudio
	const missing = Object.entries(health.controls).flatMap(([name, presence]) =>
		presence === "missing" ? [name] : [],
	)

	yield* Console.log(JSON.stringify(yield* Schema.encodeEffect(Health)(health), null, "\t"))

	if (Option.isSome(health.failure))
		return yield* Effect.fail(
			[health.failure.value.message, health.failure.value.fix].filter(Boolean).join(". "),
		)

	if (health.studio === "missing") return yield* Effect.fail("Bambu Studio is not running")

	if (missing.length > 0) return yield* Effect.fail(`Controls missing: ${missing.join(", ")}`)

	if (health.unsavedPrompt === "remembered")
		return yield* Effect.fail(
			"Studio's config remembers an answer to the unsaved project prompt (save_project_choise), so Studio discards unsaved changes in any project without asking. Stop the Studio session, set the key to an empty string, and start it again",
		)

	if (health.camera === "playing")
		return yield* Effect.fail(
			"Studio's Camera panel is still playing after the driver tried to stop it",
		)
})

program.pipe(Effect.provide(StudioLive), BunRuntime.runMain)
