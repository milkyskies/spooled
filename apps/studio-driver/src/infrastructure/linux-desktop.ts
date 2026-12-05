import { Duration, Effect, Layer, Option, Schema } from "effect"
import { waitFor } from "../application/use-case/studio-steps"
import { findButton, parseAxTree } from "../domain/models/ax-element"
import { importChooserTitle, pickMainWindow, StudioWindow } from "../domain/models/studio-window"
import { AppControls, type OpenPanel } from "../domain/services/app-controls"
import { CuaDriver, DriverError } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { ScreenSession } from "../domain/services/screen-session"
import { LinuxConfig } from "./config"
import { DesktopHelper, type HelperRequest, helperCall } from "./desktop-helper"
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
const NamedWindows = Schema.Array(
	Schema.Struct({
		window_id: Schema.Number,
		title: Schema.String,
		mapped: Schema.Boolean,
		hidden: Schema.Boolean,
		listed: Schema.Boolean,
		bounds: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
	}),
)
const Checkboxes = Schema.Array(Schema.Struct({ label: Schema.String, ticked: Schema.Boolean }))

const ignored = Schema.Unknown

// A key with a window id goes to that window, which the helper activates first. Without one it goes to the focused window.
const keyRequest = (keys: ReadonlyArray<string>, windowId: number | undefined): HelperRequest =>
	windowId === undefined ? { op: "key", keys } : { op: "key", keys, window_id: windowId }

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
			pressKey: (_pid, key, windowId) =>
				call(keyRequest([key], windowId), ignored).pipe(Effect.asVoid),
			hotkey: (_pid, keys, windowId) =>
				call(keyRequest(keys, windowId), ignored).pipe(Effect.asVoid),
			typeText: (_pid, text) => call({ op: "type", text }, ignored).pipe(Effect.asVoid),
		})
	}),
)

const Found = Schema.Struct({ found: Schema.Boolean })

// How long a window closed with Escape gets to go.
const closeWait = Duration.seconds(3)

// Studio paints its menu bar on Linux, so the helper opens the File menu with the pointer and never calls an AT-SPI action on a menu item, which once blocked Studio's main thread for good. The preset manager's rows are AT-SPI toggle buttons, and Import Configs opens GTK's file chooser, which takes a path.
export const LinuxAppControlsLive = Layer.effect(
	AppControls,
	Effect.gen(function* () {
		const helper = yield* DesktopHelper
		const timing = yield* DriverTiming
		const { fitWidth, fitHeight } = yield* LinuxConfig
		const provided = <A, E>(effect: Effect.Effect<A, E, DesktopHelper | DriverTiming>) =>
			effect.pipe(
				Effect.provideService(DesktopHelper, helper),
				Effect.provideService(DriverTiming, timing),
			)
		const windows = helperCall({ op: "windows" }, Schema.Array(StudioWindow))
		const mainWindow = windows.pipe(
			Effect.flatMap((shown) =>
				Option.match(pickMainWindow(shown), {
					onNone: () => Effect.fail(new DriverError({ reason: "Studio has no main window" })),
					onSome: Effect.succeed,
				}),
			),
		)
		const titled = (title: string) =>
			windows.pipe(
				Effect.map((shown) =>
					Option.fromNullishOr(
						shown.find((window) => window.is_on_screen && window.title === title),
					),
				),
			)
		const pressButton = (window: StudioWindow, label: string) =>
			helperCall({ op: "tree", window_id: window.window_id }, Schema.String).pipe(
				Effect.map((tree) =>
					findButton(parseAxTree(tree), label).pipe(Option.flatMap((button) => button.index)),
				),
				Effect.flatMap(
					Option.match({
						onNone: () => Effect.succeed(false),
						onSome: (index) =>
							helperCall({ op: "press", window_id: window.window_id, index }, ignored).pipe(
								Effect.as(true),
							),
					}),
				),
			)
		const chooser = titled(importChooserTitle)

		return AppControls.of({
			pressMenuItem: (_pid, path) =>
				provided(
					mainWindow.pipe(
						Effect.flatMap((main) =>
							helperCall({ op: "menu", window_id: main.window_id, path, click: true }, ignored),
						),
						Effect.asVoid,
					),
				),
			hasMenuItems: (_pid, paths) =>
				provided(
					mainWindow.pipe(
						Effect.flatMap((main) =>
							helperCall({ op: "menu", window_id: main.window_id, paths, click: false }, Found),
						),
						Effect.map(({ found }) => found),
					),
				),
			checkboxes: (_pid, windowTitle) =>
				provided(helperCall({ op: "checkboxes", title: windowTitle }, Checkboxes)),
			toggleCheckbox: (_pid, windowTitle, position) =>
				provided(helperCall({ op: "toggle", title: windowTitle, position }, ignored)).pipe(
					Effect.asVoid,
				),
			buttonFrames: (_pid, windowTitle, label) =>
				provided(helperCall({ op: "frames", title: windowTitle, label }, Frames)),
			// Studio paints its close box, so the window is raised and closed with Escape, and has to be gone within 3 seconds.
			closeWindow: (_pid, windowTitle) =>
				provided(
					Effect.gen(function* () {
						const window = yield* titled(windowTitle)

						if (Option.isNone(window)) return

						yield* helperCall(
							{ op: "key", keys: ["escape"], window_id: window.value.window_id },
							ignored,
						)

						const gone = yield* waitFor(
							titled(windowTitle).pipe(
								Effect.map((still) => (Option.isNone(still) ? Option.some(true) : Option.none())),
							),
							closeWait,
						)

						if (Option.isNone(gone))
							return yield* new DriverError({
								reason: `${windowTitle} stayed open after Escape`,
							})
					}),
				),
			fitWindow: (_pid, windowId) =>
				provided(
					helperCall(
						{ op: "fit", window_id: windowId, width: fitWidth, height: fitHeight },
						ignored,
					),
				).pipe(Effect.asVoid),
			openPanel: () =>
				provided(chooser).pipe(
					Effect.map(Option.map((): OpenPanel => ({ folder: "", files: [] }))),
				),
			// Ctrl+L opens the chooser's location field, which takes the absolute path, as print-prepare's chooser does.
			chooseFile: (_pid, path) =>
				provided(
					Effect.gen(function* () {
						const shown = yield* chooser

						if (Option.isNone(shown)) return false

						const id = shown.value.window_id

						yield* helperCall({ op: "key", keys: ["ctrl", "l"], window_id: id }, ignored)
						yield* helperCall({ op: "type", text: path, window_id: id }, ignored)

						return yield* pressButton(shown.value, "Open")
					}),
				),
			namedWindows: (_pid, title) => provided(helperCall({ op: "named", title }, NamedWindows)),
			revealWindow: (_pid, windowId) =>
				provided(helperCall({ op: "reveal", window_id: windowId }, ignored)).pipe(Effect.asVoid),
			closeBox: (_pid, windowId) =>
				provided(helperCall({ op: "close_box", window_id: windowId }, ignored)).pipe(Effect.asVoid),
			cancelOpenPanel: () =>
				provided(
					Effect.gen(function* () {
						const shown = yield* chooser

						if (Option.isNone(shown)) return

						if (!(yield* pressButton(shown.value, "Cancel")))
							yield* helperCall(
								{ op: "key", keys: ["escape"], window_id: shown.value.window_id },
								ignored,
							)
					}),
				),
		})
	}),
)

// Xvfb has no lock screen.
export const UnlockedScreenSessionLive = Layer.succeed(
	ScreenSession,
	ScreenSession.of({ isLocked: Effect.succeed(false) }),
)
