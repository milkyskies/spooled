import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option } from "effect"
import { readCamera } from "../domain/services/camera-panel"
import { TextReader } from "../domain/services/cua-driver"
import {
	answerDialog,
	DialogAnswer,
	findLabelLine,
	findSlotsOnScreen,
	mergeReads,
	readHeaterRows,
	readPrinterName,
	zoomRegions,
} from "../domain/services/screen-text"
import { DesktopHelperLive } from "./desktop-helper"
import { RapidOcrTextReaderLive } from "./rapid-ocr-text-reader"

const helper = fileURLToPath(new URL("../../linux/helper/studio_desktop.py", import.meta.url))
const python = fileURLToPath(new URL("../../linux/helper/.venv/bin/python", import.meta.url))
const png = (name: string) =>
	new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)))

// The helper needs its uv venv (`uv sync` in linux/helper) and the system's python3-gi, which only ceres has.
const helperReady =
	existsSync(python) &&
	spawnSync(python, ["-I", "-c", "import gi, rapidocr"], { stdio: "ignore" }).status === 0

const ReaderTest = RapidOcrTextReaderLive.pipe(
	Layer.provide(DesktopHelperLive),
	Layer.provide(BunServices.layer),
	Layer.provide(
		ConfigProvider.layer(ConfigProvider.fromUnknown({ STUDIO_DESKTOP_HELPER: helper })),
	),
)

const read = (name: string) => TextReader.use((reader) => reader.read(png(name)))

// The Device page as the Linux backend reads it: the whole window at scale 1, then the Control and AMS panels at 2x.
const readZoomed = (name: string, size: { width: number; height: number }) =>
	Effect.gen(function* () {
		const reader = yield* TextReader
		const whole = yield* reader.read(png(name))
		const regions = zoomRegions(whole, size)
		const crops = yield* Effect.forEach(regions, (region) =>
			reader.readRegion(png(name), region, 2),
		)

		return { whole, regions, lines: mergeReads(whole, crops) }
	})

describe.skipIf(!helperReady)("RapidOCR through the Linux helper", () => {
	it.live(
		"reads all four heater rows of the page whose left nozzle reads 25  / /0, at scale 1 and with the 2x Control crop",
		() =>
			Effect.gen(function* () {
				const shot = "linux/device-idle-slash.png"
				const { whole, regions, lines } = yield* readZoomed(shot, { width: 1198, height: 773 })

				expect(regions.length).toBe(2)
				expect(readHeaterRows(whole).map((row) => [row.current, row.target])).toEqual([
					[25, 0],
					[26, 0],
					[23, 0],
					[21, 0],
				])
				expect(readHeaterRows(lines).map((row) => [row.current, row.target])).toEqual([
					[25, 0],
					[26, 0],
					[23, 0],
					[21, 0],
				])
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads every slot's material, and Ext, Load and Unload, from the wide Device page through the 2x AMS crop",
		() =>
			Effect.gen(function* () {
				const { lines } = yield* readZoomed("linux/device-idle-wide.png", {
					width: 1918,
					height: 1050,
				})

				expect(
					[...findSlotsOnScreen(lines)].map(([slot, { material }]) => [slot, material]),
				).toEqual([
					["A1", "PETG"],
					["A2", "PETG"],
					["A3", "Empty"],
					["A4", "Empty"],
					["Ext", "PLA"],
				])
				expect(Option.isSome(findLabelLine(lines, "Load"))).toBe(true)
				expect(Option.isSome(findLabelLine(lines, "Unload"))).toBe(true)
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads all four slots empty, A2 and A3 included, from the Device page saved by the failed slot-set of 2026-12-04",
		() =>
			Effect.gen(function* () {
				const { lines } = yield* readZoomed("linux/device-slot-set-empty.png", {
					width: 1918,
					height: 1050,
				})

				expect(
					[...findSlotsOnScreen(lines)].map(([slot, { material }]) => [slot, material]),
				).toEqual([
					["A1", "Empty"],
					["A2", "Empty"],
					["A3", "Empty"],
					["A4", "Empty"],
					["Ext", "PLA"],
				])
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads the Linux Camera panel's Non-live image as stopped",
		() =>
			Effect.gen(function* () {
				expect(readCamera(yield* read("linux/device-idle.png"))).toBe("stopped")
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads Keep it On and Still turn it Off on Studio's light warning, and refuses a stop with Keep it On",
		() =>
			Effect.gen(function* () {
				const lines = yield* read("light-dialog.png")

				expect(Option.isSome(findLabelLine(lines, "Still turn it Off"))).toBe(true)
				expect(
					DialogAnswer.$match(answerDialog(lines, "stop"), {
						Confirm: () => Option.none(),
						Refuse: ({ dismiss }) => Option.map(dismiss, (button) => button.text),
					}),
				).toEqual(Option.some("Keep it On"))
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads the Camera panel as playing by its Live badge and as stopped by Video Stopped.",
		() =>
			Effect.gen(function* () {
				expect(readCamera(yield* read("camera-playing.png"))).toBe("playing")
				expect(readCamera(yield* read("camera-stopped.png"))).toBe("stopped")
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)

	it.live(
		"reads no printer on the signed-out Linux Device page, and Open Project on the signed-in Home page",
		() =>
			Effect.gen(function* () {
				const device = yield* read("linux/device-signed-out.png")

				expect(Option.isSome(findLabelLine(device, "Printing Progress"))).toBe(true)
				expect(readPrinterName(device)).toEqual(Option.none())
				expect(
					Option.isSome(findLabelLine(yield* read("linux/home-signed-in.png"), "Open Project")),
				).toBe(true)
			}).pipe(Effect.provide(ReaderTest)),
		60_000,
	)
})
