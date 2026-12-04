import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"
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
})
