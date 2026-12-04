import { existsSync, mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Result } from "effect"
import { runProcess } from "./run-process"

const alive = (pid: number) => Result.isSuccess(Result.try(() => process.kill(pid, 0)))

describe("runProcess", () => {
	it.live("fails with a DriverError and kills a child that ignores SIGTERM and never exits", () =>
		Effect.gen(function* () {
			const pidFile = join(mkdtempSync(join(tmpdir(), "run-process-")), "pid")
			const started = Date.now()
			const error = yield* runProcess(
				"/bin/sh",
				["-c", `trap "" TERM; echo $$ > ${pidFile}; sleep 30`],
				Duration.millis(300),
			).pipe(Effect.flip)
			const waited = Date.now() - started

			expect(error.reason).toBe("sh -c did not finish within 0.3 seconds, so the driver killed it")
			expect(waited).toBeLessThan(1000)
			expect(existsSync(pidFile)).toBe(true)

			const pid = Number(readFileSync(pidFile, "utf8").trim())

			yield* Effect.sleep("2500 millis")

			expect(alive(pid)).toBe(false)
		}).pipe(Effect.provide(BunServices.layer)),
	)

	it.live("returns a child's output when it exits within the limit", () =>
		Effect.gen(function* () {
			const output = yield* runProcess("/bin/echo", ["hello"], Duration.seconds(5))

			expect(output).toEqual({ stdout: "hello\n", stderr: "", exitCode: 0 })
		}).pipe(Effect.provide(BunServices.layer)),
	)
})
