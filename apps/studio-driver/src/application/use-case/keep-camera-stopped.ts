import { Effect, Option } from "effect"
import type { CameraState } from "../../domain/models/health"
import { findCameraButton, readCamera } from "../../domain/services/camera-panel"
import { CuaDriver, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { type TextLine, toClickSpace } from "../../domain/services/screen-text"
import type { DevicePage } from "./open-device-page"

type CameraView = { readonly camera: CameraState; readonly lines: ReadonlyArray<TextLine> }

const unseen: CameraView = { camera: "unknown", lines: [] }

const look = (page: DevicePage) =>
	Effect.gen(function* () {
		const driver = yield* CuaDriver
		const reader = yield* TextReader
		const screenshot = yield* driver.screenshot(page.window.window_id)
		const lines = yield* reader.read(screenshot.png)

		return { screenshot, lines, camera: readCamera(lines) }
	})

// Studio's Camera panel plays whenever the Device tab shows, and while it plays the printer answers spooled's own camera busy. The driver keeps the Device tab open, so it stops the panel each time it looks. Screenshots need the window on screen.
export const keepCameraStopped = (page: DevicePage) =>
	Effect.gen(function* () {
		if (!page.window.is_on_screen) return unseen

		const driver = yield* CuaDriver
		const timing = yield* DriverTiming
		const seen = yield* look(page)

		if (seen.camera !== "playing") return seen

		const icon = findCameraButton(seen.lines, seen.screenshot.png)

		if (Option.isNone(icon)) return seen

		const point = toClickSpace(icon.value, seen.screenshot, yield* driver.maxImageDimension)

		yield* driver.clickAt(page.pid, page.window.window_id, point.x, point.y)
		yield* Effect.sleep(timing.settle)

		return yield* look(page)
	})
