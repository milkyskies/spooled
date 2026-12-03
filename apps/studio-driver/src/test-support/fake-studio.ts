import { readFileSync } from "node:fs"
import { Duration, Effect, Layer, Option, Schema } from "effect"
import { infoDialogTitle, StudioWindow } from "../domain/models/studio-window"
import { CuaDriver, type Screenshot, TextReader } from "../domain/services/cua-driver"
import { DriverTiming } from "../domain/services/driver-timing"
import { TextLine } from "../domain/services/screen-text"
import {
	IdGeneratorLive,
	MemoryCommandStoreLive,
	StudioLockLive,
} from "../infrastructure/memory-command-store"

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url))

const ocrFixture = (name: string) =>
	Schema.decodeUnknownSync(Schema.Array(TextLine))(JSON.parse(fixture(name).toString("utf8")))

export const studioPid = 41756
export const mainWindowId = 30934
export const dialogWindowId = 31600

export const devicePrintingTree = fixture("device-printing.tree.md").toString("utf8")
export const prepareTabTree = fixture("prepare-tab.tree.md").toString("utf8")

const savedWindows = Schema.decodeUnknownSync(
	Schema.Struct({ windows: Schema.Array(StudioWindow) }),
)(JSON.parse(fixture("windows.json").toString("utf8"))).windows

export type Shot = Screenshot & { readonly lines: ReadonlyArray<TextLine> }

// The Device page in the light theme, read by Vision on 2026-12-03 during a print. Only its text is kept.
export const devicePageLines = ocrFixture("device-printing.ocr.json")

// The Device page in the dark theme on 2026-12-03, with the camera video blanked out except its Live badge.
export const cameraPlayingShot: Shot = {
	png: new Uint8Array(fixture("camera-playing.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-playing.ocr.json"),
}

// The same page after its Camera panel's stop button was clicked.
export const cameraStoppedShot: Shot = {
	png: new Uint8Array(fixture("camera-stopped.png")),
	width: 1880,
	height: 1140,
	lines: ocrFixture("camera-stopped.ocr.json"),
}

// The confirmation Studio opened when Lamp was pressed during a print, the only "Bambu Studio info" dialog seen so far.
export const lightDialogShot: Shot = {
	png: new Uint8Array(fixture("light-dialog.png")),
	width: 1738,
	height: 398,
	lines: ocrFixture("light-dialog.ocr.json"),
}

export type FakeStudio = {
	running: boolean
	tree: string
	// The tree the main window shows once its Device tab is clicked.
	deviceTree: string
	mainShot: Shot
	// What a press of each element index opens, if anything.
	dialogOnPress: Map<number, Shot>
	dialog: Option.Option<Shot>
	// False keeps a dialog open whatever is clicked in it.
	dialogCloses: boolean
	presses: Array<number>
	clicks: Array<{ windowId: number; x: number; y: number }>
}

export const makeFakeStudio = (overrides: Partial<FakeStudio> = {}): FakeStudio => ({
	running: true,
	tree: devicePrintingTree,
	deviceTree: devicePrintingTree,
	mainShot: cameraStoppedShot,
	dialogOnPress: new Map(),
	dialog: Option.none(),
	dialogCloses: true,
	presses: [],
	clicks: [],
	...overrides,
})

const dialogWindow: StudioWindow = {
	window_id: dialogWindowId,
	title: infoDialogTitle,
	layer: 0,
	is_on_screen: true,
	bounds: { width: 869, height: 199 },
}

// Stands in for cua-driver and Vision with saved trees and screenshots, and records every press and click.
export const fakeStudioLayer = (studio: FakeStudio) => {
	const shotFor = (windowId: number) =>
		windowId === dialogWindowId
			? Option.getOrElse(studio.dialog, () => studio.mainShot)
			: studio.mainShot
	const shots = () => [studio.mainShot, ...Option.toArray(studio.dialog)]

	const driver = CuaDriver.of({
		findRunningApp: () =>
			Effect.sync(() => (studio.running ? Option.some(studioPid) : Option.none())),
		listWindows: () =>
			Effect.sync(() => [
				...savedWindows,
				...Option.toArray(Option.as(studio.dialog, dialogWindow)),
			]),
		windowTree: () => Effect.sync(() => studio.tree),
		screenshot: (windowId) => Effect.sync(() => shotFor(windowId)),
		pressElement: (_pid, _windowId, index) =>
			Effect.sync(() => {
				studio.presses.push(index)
				studio.dialog = Option.fromNullishOr(studio.dialogOnPress.get(index))
			}),
		clickAt: (_pid, windowId, x, y) =>
			Effect.sync(() => {
				studio.clicks.push({ windowId, x, y })

				if (windowId === mainWindowId && studio.tree !== studio.deviceTree)
					studio.tree = studio.deviceTree
				else if (windowId === mainWindowId && studio.mainShot === cameraPlayingShot)
					studio.mainShot = cameraStoppedShot

				if (windowId === dialogWindowId && studio.dialogCloses) studio.dialog = Option.none()
			}),
		maxImageDimension: Effect.succeed(1568),
	})

	const reader = TextReader.of({
		read: (png) => Effect.sync(() => shots().find((shot) => shot.png === png)?.lines ?? []),
	})

	return Layer.mergeAll(
		Layer.succeed(CuaDriver, driver),
		Layer.succeed(TextReader, reader),
		Layer.succeed(DriverTiming, {
			settle: Duration.millis(1),
			dialogWait: Duration.millis(30),
			pollEvery: Duration.millis(1),
			commandTimeout: Duration.seconds(2),
		}),
		MemoryCommandStoreLive,
		StudioLockLive,
		IdGeneratorLive,
	)
}
