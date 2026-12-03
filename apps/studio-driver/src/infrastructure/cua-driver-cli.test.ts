import { fileURLToPath } from "node:url"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option } from "effect"
import { parseAxTree } from "../domain/models/ax-element"
import { CuaDriver } from "../domain/services/cua-driver"
import { CuaDriverLive, missingGrants } from "./cua-driver-cli"

const fakeCli = fileURLToPath(new URL("../../fixtures/fake-cua-driver/cua-driver", import.meta.url))

const DriverTest = CuaDriverLive.pipe(
	Layer.provide(BunServices.layer),
	Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ CUA_DRIVER_PATH: fakeCli }))),
)

describe("the cua-driver command line adapter", () => {
	it.live("reads Studio's pid, windows and tree", () =>
		Effect.gen(function* () {
			const driver = yield* CuaDriver

			expect(yield* driver.findRunningApp("com.bambulab.bambu-studio")).toEqual(Option.some(41756))
			expect(yield* driver.findRunningApp("com.apple.TextEdit")).toEqual(Option.none())
			expect((yield* driver.listWindows(41756)).map((window) => window.title)).toEqual(["holder"])
			expect(
				parseAxTree(yield* driver.windowTree(41756, 30934)).map((element) => element.help),
			).toContainEqual(Option.some("Pause"))
		}).pipe(Effect.provide(DriverTest)),
	)

	it.live("turns a refused click into a DriverError carrying cua-driver's words", () =>
		Effect.gen(function* () {
			const driver = yield* CuaDriver
			const error = yield* driver.pressElement(41756, 30934, 1).pipe(Effect.flip)

			expect(error.reason).toBe(
				"click failed: No cached AX state for pid 41756 window 30934. Call get_window_state first.",
			)
		}).pipe(Effect.provide(DriverTest)),
	)

	it.live("passes the access check when CuaDriver holds both grants", () =>
		CuaDriver.use((driver) => driver.checkAccess).pipe(Effect.provide(DriverTest)),
	)

	it("names the grants check_permissions reports missing", () => {
		expect(missingGrants("✅ Accessibility: granted.\n✅ Screen Recording: granted.")).toEqual([])
		expect(missingGrants("✅ Accessibility: granted.\n❌ Screen Recording: NOT granted.")).toEqual([
			"Screen Recording",
		])
		expect(missingGrants("")).toEqual(["Accessibility", "Screen Recording"])
	})
})
