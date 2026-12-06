import { Clock, Data, Duration, Effect, Option } from "effect"
import { notConfirmed } from "../../domain/models/failure"
import type { StudioWindow } from "../../domain/models/studio-window"
import { AppControls } from "../../domain/services/app-controls"
import { CuaDriver, type Screenshot, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import { isFlat, type TextLine } from "../../domain/services/screen-text"
import { StudioBackend } from "../../domain/services/studio-backend"

// One capture of a window and its text. None when the capture is flat on Linux: OCR of a black window reads nothing, which would look like a dialog with no buttons. The Mac never sees one flat, so it always reads.
export const readPainted = (windowId: number) =>
	Effect.gen(function* () {
		const { sendDialogWindow } = yield* StudioBackend
		const screenshot = yield* CuaDriver.use((driver) => driver.screenshot(windowId))

		if (sendDialogWindow === "named" && isFlat(screenshot.png))
			return Option.none<{ screenshot: Screenshot; lines: ReadonlyArray<TextLine> }>()

		const lines = yield* TextReader.use((reader) => reader.read(screenshot.png))

		return Option.some({ screenshot, lines })
	})

export type DialogView = Data.TaggedEnum<{
	Painted: {
		readonly window: StudioWindow
		readonly lines: ReadonlyArray<TextLine>
		readonly screenshot: Screenshot
	}
	Blank: { readonly window: StudioWindow; readonly flatFor: Duration.Duration }
}>
export const DialogView = Data.taggedEnum<DialogView>()

// Reads a dialog. On Linux Studio may leave a window black until the pointer enters it, so a flat capture raises the window at once and then at most once per settle, and the window gets paintWait to paint. Nothing is clicked or typed in it. On the Mac it is one plain read.
export const viewDialog = (pid: number, window: StudioWindow) =>
	Effect.gen(function* () {
		const timing = yield* DriverTiming
		const started = yield* Clock.currentTimeMillis
		let revealedAt: number | undefined

		while (true) {
			const read = yield* readPainted(window.window_id)

			if (Option.isSome(read)) return DialogView.Painted({ window, ...read.value })

			const now = yield* Clock.currentTimeMillis

			if (now - started >= Duration.toMillis(timing.paintWait))
				return DialogView.Blank({ window, flatFor: timing.paintWait })

			if (revealedAt === undefined || now - revealedAt >= Duration.toMillis(timing.settle)) {
				yield* AppControls.use((controls) => controls.revealWindow(pid, window.window_id))
				revealedAt = now
			}

			yield* Effect.sleep(timing.pollEvery)
		}
	})

// What a dialog the driver must read fails with when it stays black.
export const blankFailure = (view: Data.TaggedEnum.Value<DialogView, "Blank">) =>
	notConfirmed(
		`Studio's ${view.window.title} dialog stayed blank for ${Duration.toSeconds(view.flatFor)} seconds after the driver raised it`,
		{ dialog: JSON.stringify({ title: view.window.title, window_id: view.window.window_id }) },
	)

// Reads a dialog and fails when it stays black.
export const readDialog = (pid: number, window: StudioWindow) =>
	Effect.gen(function* () {
		const view = yield* viewDialog(pid, window)

		return yield* DialogView.$match(view, {
			Painted: (painted) => Effect.succeed(painted),
			Blank: (blank) => Effect.fail(blankFailure(blank)),
		})
	})
