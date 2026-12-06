import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Duration, Effect, Layer } from "effect"
import { AppControls } from "../domain/services/app-controls"
import { CuaDriver, DriverError } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { DesktopHelper, type HelperRequest } from "./desktop-helper"
import { LinuxAppControlsLive, LinuxCuaDriverLive } from "./linux-desktop"

const mainId = 4194341
const managerId = 4194999
const chooserId = 4195111

const window = (window_id: number, title: string, width: number, height: number) => ({
	window_id,
	title,
	layer: 0,
	is_on_screen: true,
	bounds: { width, height },
})

// A stand-in for linux/helper/studio_desktop.py: it records every request and fails the test on any AT-SPI press outside the chooser.
const fakeHelper = (options: { managerCloses: boolean }) => {
	const requests: Array<HelperRequest> = []
	let managerOpen = true
	const helper = DesktopHelper.of({
		call: (request) =>
			Effect.suspend((): Effect.Effect<unknown, DriverError> => {
				requests.push(request)

				switch (request.op) {
					case "windows":
						return Effect.succeed([
							window(mainId, "Untitled", 1918, 1050),
							...(managerOpen ? [window(managerId, "Management user presets", 788, 566)] : []),
							window(chooserId, "Select profile to load:", 800, 600),
						])
					case "key":
						if (request.window_id === managerId && options.managerCloses) managerOpen = false

						return Effect.succeed(null)
					case "menu":
						return Effect.succeed(request.click ? {} : { found: true })
					case "named":
						return Effect.succeed([
							{
								window_id: 31427,
								title: request.title,
								mapped: true,
								hidden: false,
								listed: false,
								bounds: { width: 700, height: 660 },
							},
						])
					case "tree":
						return Effect.succeed(
							[
								'- AXApplication "bambu-studio"',
								'  - [0] AXWindow "Select profile to load:"',
								'    - [1] AXButton "Cancel" actions=[click]',
								'    - [2] AXButton "Open" actions=[click]',
							].join("\n"),
						)
					case "press":
						return request.window_id === chooserId
							? Effect.succeed("action")
							: Effect.fail(
									new DriverError({
										reason: `an AT-SPI action was sent to window ${request.window_id}`,
									}),
								)
					default:
						return Effect.succeed(null)
				}
			}),
	})

	return { requests, helper }
}

const controlsWith = (helper: DesktopHelper["Service"]) =>
	LinuxAppControlsLive.pipe(
		Layer.provide(Layer.succeed(DesktopHelper, helper)),
		Layer.provide(
			Layer.succeed(DriverTiming, {
				settle: Duration.millis(1),
				dialogWait: Duration.millis(30),
				pollEvery: Duration.millis(10),
				commandTimeout: Duration.seconds(2),
				loadWait: Duration.millis(30),
				paintWait: Duration.millis(100),
				stopWait: Duration.millis(200),
				sendWait: Duration.millis(30),
				sliceWait: Duration.millis(200),
				sliceIdle: Duration.millis(50),
				printTimeout: Duration.seconds(2),
				lockWait: Duration.millis(100),
				healthTimeout: Duration.seconds(1),
			}),
		),
		Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))),
	)

describe("Studio's controls on Linux", () => {
	it.live(
		"opens File menu items through the helper's pointer walk on the main window, with no AT-SPI press",
		() => {
			const { requests, helper } = fakeHelper({ managerCloses: true })

			return Effect.gen(function* () {
				const controls = yield* AppControls

				yield* controls.pressMenuItem(1, ["File", "Batch Preset Management"])

				expect(
					yield* controls.hasMenuItems(1, [
						["File", "Import", "Import Configs..."],
						["File", "Batch Preset Management"],
					]),
				).toBe(true)
				expect(requests.filter((request) => request.op === "menu")).toEqual([
					{ op: "menu", window_id: mainId, path: ["File", "Batch Preset Management"], click: true },
					{
						op: "menu",
						window_id: mainId,
						paths: [
							["File", "Import", "Import Configs..."],
							["File", "Batch Preset Management"],
						],
						click: false,
					},
				])
				expect(requests.some((request) => request.op === "press")).toBe(false)
			}).pipe(Effect.provide(controlsWith(helper)))
		},
	)

	it.live("closes the preset manager with Escape and checks it is gone", () => {
		const { requests, helper } = fakeHelper({ managerCloses: true })

		return Effect.gen(function* () {
			yield* AppControls.use((controls) => controls.closeWindow(1, "Management user presets"))

			expect(requests.filter((request) => request.op === "key")).toEqual([
				{ op: "key", keys: ["escape"], window_id: managerId },
			])
		}).pipe(Effect.provide(controlsWith(helper)))
	})

	it.live(
		"fails when the preset manager stays open after Escape",
		() => {
			const { helper } = fakeHelper({ managerCloses: false })

			return Effect.gen(function* () {
				const error = yield* AppControls.use((controls) =>
					controls.closeWindow(1, "Management user presets"),
				).pipe(Effect.flip)

				expect(error._tag).toBe("DriverError")
			}).pipe(Effect.provide(controlsWith(helper)))
		},
		10_000,
	)

	it.live("types the bundle's absolute path into GTK's chooser and presses its Open", () => {
		const { requests, helper } = fakeHelper({ managerCloses: true })
		const path = "/home/onesc/.cache/spooled-studio-driver/presets/spooled.bbsflmt"

		return Effect.gen(function* () {
			expect(yield* AppControls.use((controls) => controls.chooseFile(1, path))).toBe(true)
			expect(requests.filter((request) => ["key", "type", "press"].includes(request.op))).toEqual([
				{ op: "key", keys: ["ctrl", "l"], window_id: chooserId },
				{ op: "type", text: path, window_id: chooserId },
				{ op: "press", window_id: chooserId, index: 2 },
			])
		}).pipe(Effect.provide(controlsWith(helper)))
	})
})

describe("the Send print job dialog's helper ops on Linux", () => {
	it.live(
		"looks the dialog up by name, raises it and clicks its close box, and sends no key",
		() => {
			const { requests, helper } = fakeHelper({ managerCloses: false })

			return Effect.gen(function* () {
				const controls = yield* AppControls
				const named = yield* controls.namedWindows(1, "Send print job")

				yield* controls.revealWindow(1, 31427)
				yield* controls.closeBox(1, 31427)

				expect(named.map((window) => [window.window_id, window.mapped, window.listed])).toEqual([
					[31427, true, false],
				])
				expect(requests).toEqual([
					{ op: "named", title: "Send print job" },
					{ op: "reveal", window_id: 31427 },
					{ op: "close_box", window_id: 31427 },
				])
			}).pipe(Effect.provide(controlsWith(helper)))
		},
	)
})

describe("Studio's keyboard on Linux", () => {
	it.live(
		"sends a key to the window it names, and to the focused window when it names none",
		() => {
			const { requests, helper } = fakeHelper({ managerCloses: false })

			return Effect.gen(function* () {
				const driver = yield* CuaDriver

				yield* driver.pressKey(1, "escape", managerId)
				yield* driver.hotkey(1, ["ctrl", "a"], chooserId)
				yield* driver.pressKey(1, "return")

				expect(requests.filter((request) => request.op === "key")).toEqual([
					{ op: "key", keys: ["escape"], window_id: managerId },
					{ op: "key", keys: ["ctrl", "a"], window_id: chooserId },
					{ op: "key", keys: ["return"] },
				])
			}).pipe(
				Effect.provide(
					LinuxCuaDriverLive.pipe(Layer.provide(Layer.succeed(DesktopHelper, helper))),
				),
			)
		},
	)
})
