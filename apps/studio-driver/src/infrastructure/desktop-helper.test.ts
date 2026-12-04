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
})
