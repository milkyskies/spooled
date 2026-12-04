import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Result } from "effect"
import { DesktopHelper, DesktopHelperLive } from "./desktop-helper"

// A stand-in helper: "app" finds no Studio, and "windows" answers the helper's own process id.
const fakeHelper = () => {
	const folder = mkdtempSync(join(tmpdir(), "desktop-helper-"))
	mkdirSync(join(folder, ".venv", "bin"), { recursive: true })
	symlinkSync("/usr/bin/python3", join(folder, ".venv", "bin", "python"))
	writeFileSync(
		join(folder, "helper.py"),
		[
			"import json, os, sys",
			"for line in sys.stdin:",
			"    op = json.loads(line)['op']",
			"    result = None if op == 'app' else os.getpid()",
			"    print(json.dumps({'ok': True, 'result': result}), flush=True)",
		].join("\n"),
	)

	return join(folder, "helper.py")
}

// A stand-in helper that finds no Studio until a helper has been started once, as after a session restart: the first helper holds the old bus.
const restartedHelper = () => {
	const folder = mkdtempSync(join(tmpdir(), "desktop-helper-"))
	mkdirSync(join(folder, ".venv", "bin"), { recursive: true })
	symlinkSync("/usr/bin/python3", join(folder, ".venv", "bin", "python"))
	writeFileSync(
		join(folder, "helper.py"),
		[
			"import json, os, sys",
			`marker = ${JSON.stringify(join(folder, "started"))}`,
			"first = not os.path.exists(marker)",
			"open(marker, 'a').close()",
			"for line in sys.stdin:",
			"    op = json.loads(line)['op']",
			"    result = (None if first else {'pid': 4242}) if op == 'app' else os.getpid()",
			"    print(json.dumps({'ok': True, 'result': result}), flush=True)",
		].join("\n"),
	)

	return join(folder, "helper.py")
}

// A stand-in helper that answers "tree" late, a second after "windows" would answer, and "windows" with its own process id.
const slowTreeHelper = () => {
	const folder = mkdtempSync(join(tmpdir(), "desktop-helper-"))
	mkdirSync(join(folder, ".venv", "bin"), { recursive: true })
	symlinkSync("/usr/bin/python3", join(folder, ".venv", "bin", "python"))
	writeFileSync(
		join(folder, "helper.py"),
		[
			"import json, os, sys, time",
			"for line in sys.stdin:",
			"    op = json.loads(line)['op']",
			"    if op == 'tree':",
			"        time.sleep(1)",
			"        result = 'the tree'",
			"    else:",
			"        result = os.getpid()",
			"    print(json.dumps({'ok': True, 'result': result}), flush=True)",
		].join("\n"),
	)

	return join(folder, "helper.py")
}

// A stand-in helper that ignores SIGTERM and never answers "tree", as a helper hung in a call to the desktop would.
const hungHelper = () => {
	const folder = mkdtempSync(join(tmpdir(), "desktop-helper-"))
	mkdirSync(join(folder, ".venv", "bin"), { recursive: true })
	symlinkSync("/usr/bin/python3", join(folder, ".venv", "bin", "python"))
	writeFileSync(
		join(folder, "helper.py"),
		[
			"import json, os, signal, sys, time",
			"signal.signal(signal.SIGTERM, signal.SIG_IGN)",
			"for line in sys.stdin:",
			"    op = json.loads(line)['op']",
			"    if op == 'tree':",
			"        time.sleep(60)",
			"    print(json.dumps({'ok': True, 'result': os.getpid()}), flush=True)",
		].join("\n"),
	)

	return join(folder, "helper.py")
}

const alive = (pid: number) => Result.isSuccess(Result.try(() => process.kill(pid, 0)))

const tree = DesktopHelper.use((helper) => helper.call({ op: "tree", window_id: 1 }))

const HelperTest = (helper: string) =>
	DesktopHelperLive.pipe(
		Layer.provide(BunServices.layer),
		Layer.provide(
			ConfigProvider.layer(ConfigProvider.fromUnknown({ STUDIO_DESKTOP_HELPER: helper })),
		),
	)

const helperPid = DesktopHelper.use((helper) => helper.call({ op: "windows" }))

describe("the desktop helper", () => {
	it.live(
		"keeps one helper while it finds Studio, and starts a new one after it finds no Studio, which may mean it holds a restarted session's old bus",
		() =>
			Effect.gen(function* () {
				const first = yield* helperPid

				expect(yield* helperPid).toBe(first)
				expect(yield* DesktopHelper.use((helper) => helper.call({ op: "app" }))).toBeNull()
				expect(yield* helperPid).not.toBe(first)
			}).pipe(Effect.provide(HelperTest(fakeHelper()))),
		20_000,
	)

	it.live(
		"asks the new helper once before it reports no Studio, so the first check after a session restart finds Studio",
		() =>
			Effect.gen(function* () {
				expect(yield* DesktopHelper.use((helper) => helper.call({ op: "app" }))).toEqual({
					pid: 4242,
				})
			}).pipe(Effect.provide(HelperTest(restartedHelper()))),
		20_000,
	)

	it.live(
		"replaces a helper whose request was interrupted mid-answer, so the next request gets its own answer and not the late one",
		() =>
			Effect.gen(function* () {
				const first = yield* helperPid

				yield* tree.pipe(Effect.timeout("200 millis"), Effect.flip)

				const next = yield* helperPid

				expect(typeof next).toBe("number")
				expect(next).not.toBe(first)
				expect(yield* helperPid).toBe(next)
			}).pipe(Effect.provide(HelperTest(slowTreeHelper()))),
		20_000,
	)

	it.live(
		"kills a hung helper that ignores SIGTERM, without making the interrupted caller wait for the kill",
		() =>
			Effect.gen(function* () {
				const first = Number(yield* helperPid)

				expect(Number.isInteger(first)).toBe(true)

				const started = Date.now()

				yield* tree.pipe(Effect.timeout("200 millis"), Effect.flip)

				expect(Date.now() - started).toBeLessThan(1000)
				expect(alive(first)).toBe(true)

				yield* Effect.sleep("2500 millis")

				expect(alive(first)).toBe(false)
				expect(Number(yield* helperPid)).not.toBe(first)
			}).pipe(Effect.provide(HelperTest(hungHelper()))),
		20_000,
	)
})
