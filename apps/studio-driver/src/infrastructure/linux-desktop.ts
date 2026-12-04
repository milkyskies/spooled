import { Effect, Layer, Option, Schema } from "effect"
import { StudioWindow } from "../domain/models/studio-window"
import { AppControls } from "../domain/services/app-controls"
import { CuaDriver, DriverError } from "../domain/services/cua-driver"
import { ScreenSession } from "../domain/services/screen-session"
import { LinuxConfig } from "./config"
import { DesktopHelper, helperCall } from "./desktop-helper"
import { pngSize } from "./png-size"

const RunningApp = Schema.NullOr(Schema.Struct({ pid: Schema.Number }))
const Shot = Schema.Struct({ png: Schema.String, width: Schema.Number, height: Schema.Number })
const Frames = Schema.Array(
	Schema.Struct({
		x: Schema.Number,
		y: Schema.Number,
		width: Schema.Number,
		height: Schema.Number,
	}),
)
const Checkboxes = Schema.Array(Schema.Struct({ label: Schema.String, ticked: Schema.Boolean }))

const ignored = Schema.Unknown

// Display :77 belongs to the driver, so input needs no grant and Studio's windows are all of the display's windows.
export const LinuxCuaDriverLive = Layer.effect(
	CuaDriver,
	Effect.gen(function* () {
		const helper = yield* DesktopHelper
		const call = <S extends Schema.Top>(
			request: Parameters<typeof helper.call>[0],
			schema: S,
		): Effect.Effect<S["Type"], DriverError, S["DecodingServices"]> =>
			helperCall(request, schema).pipe(Effect.provideService(DesktopHelper, helper))

		return CuaDriver.of({
			checkAccess: call({ op: "app" }, ignored).pipe(Effect.asVoid),
			findRunningApp: () =>
				call({ op: "app" }, RunningApp).pipe(
					Effect.map((app) => Option.fromNullishOr(app).pipe(Option.map(({ pid }) => pid))),
				),
			listWindows: () => call({ op: "windows" }, Schema.Array(StudioWindow)),
			windowTree: (_pid, windowId) => call({ op: "tree", window_id: windowId }, Schema.String),
			screenshot: (windowId) =>
				call({ op: "screenshot", window_id: windowId }, Shot).pipe(
					Effect.map(({ png }) => {
						const bytes = Uint8Array.from(Buffer.from(png, "base64"))

						return { png: bytes, ...pngSize(bytes) }
					}),
				),
			pressElement: (_pid, windowId, elementIndex) =>
				call({ op: "press", window_id: windowId, index: elementIndex }, ignored).pipe(
					Effect.asVoid,
				),
			clickAt: (_pid, windowId, x, y) =>
				call({ op: "click", window_id: windowId, x, y }, ignored).pipe(Effect.asVoid),
			pressKey: (_pid, key) => call({ op: "key", keys: [key] }, ignored).pipe(Effect.asVoid),
			hotkey: (_pid, keys) => call({ op: "key", keys }, ignored).pipe(Effect.asVoid),
			typeText: (_pid, text) => call({ op: "type", text }, ignored).pipe(Effect.asVoid),
		})
	}),
)

const paintedMenus = () =>
	new DriverError({
		reason:
			"Studio on Linux paints its menus, which are not in AT-SPI, so the driver cannot open File menu items there",
	})

// Studio's menus are painted on Linux, so the preset commands, which start from the File menu, are macOS only. Frames and checkboxes come from AT-SPI.
export const LinuxAppControlsLive = Layer.effect(
	AppControls,
	Effect.gen(function* () {
		const helper = yield* DesktopHelper
		const { fitWidth, fitHeight } = yield* LinuxConfig
		const provided = <A, E>(effect: Effect.Effect<A, E, DesktopHelper>) =>
			Effect.provideService(effect, DesktopHelper, helper)

		return AppControls.of({
			pressMenuItem: () => Effect.fail(paintedMenus()),
			hasMenuItem: () => Effect.succeed(false),
			checkboxes: (_pid, windowTitle) =>
				provided(helperCall({ op: "checkboxes", title: windowTitle }, Checkboxes)),
			toggleCheckbox: (_pid, windowTitle, position) =>
				provided(helperCall({ op: "toggle", title: windowTitle, position }, ignored)).pipe(
					Effect.asVoid,
				),
			buttonFrames: (_pid, windowTitle, label) =>
				provided(helperCall({ op: "frames", title: windowTitle, label }, Frames)),
			closeWindow: (_pid, windowTitle) =>
				Effect.fail(
					new DriverError({
						reason: `the Linux backend cannot close ${windowTitle}: Studio paints its close box`,
					}),
				),
			fitWindow: (_pid, windowId) =>
				provided(
					helperCall(
						{ op: "fit", window_id: windowId, width: fitWidth, height: fitHeight },
						ignored,
					),
				).pipe(Effect.asVoid),
			openPanel: () => Effect.succeed(Option.none()),
			chooseFile: () => Effect.succeed(false),
			cancelOpenPanel: () => Effect.void,
		})
	}),
)

// Xvfb has no lock screen.
export const UnlockedScreenSessionLive = Layer.succeed(
	ScreenSession,
	ScreenSession.of({ isLocked: Effect.succeed(false) }),
)
