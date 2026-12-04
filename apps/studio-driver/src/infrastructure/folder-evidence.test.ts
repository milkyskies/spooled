import { join } from "node:path"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Option } from "effect"
import type { StudioWindow } from "../domain/models/studio-window"
import { CuaDriver, DriverError, TextReader } from "../domain/services/cua-driver"
import type { TextLine } from "../domain/services/screen-text"
import { folderEvidence } from "./folder-evidence"

const mainWindow: StudioWindow = {
	window_id: 1,
	title: "Untitled",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 1492, height: 929 },
}

const settingWindow: StudioWindow = {
	window_id: 2,
	title: "AMS Materials Setting",
	layer: 0,
	is_on_screen: true,
	bounds: { width: 350, height: 250 },
}

const lines: ReadonlyArray<TextLine> = [{ text: "PETG", x: 2099, y: 1148, width: 74, height: 30 }]

const unused = Effect.die("not used by the evidence")

const driver = CuaDriver.of({
	checkAccess: unused,
	findRunningApp: () => Effect.succeed(Option.some(41756)),
	listWindows: () => Effect.succeed([mainWindow, settingWindow]),
	windowTree: () => Effect.succeed("- AXApplication"),
	screenshot: () => Effect.succeed({ png: new Uint8Array([1, 2, 3]), width: 2, height: 2 }),
	pressElement: () => unused,
	clickAt: () => unused,
	pressKey: () => unused,
	hotkey: () => unused,
	typeText: () => unused,
})

const capture = (reader: TextReader["Service"]) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const folder = yield* fs.makeTempDirectoryScoped()
		const evidence = yield* folderEvidence(folder)

		return yield* evidence.capture("slot-set")
	}).pipe(
		Effect.scoped,
		Effect.provide(
			Layer.mergeAll(
				Layer.succeed(CuaDriver, driver),
				Layer.succeed(TextReader, reader),
				BunServices.layer,
			),
		),
	)

describe("the evidence of a failed command", () => {
	it.live("saves each window's text lines beside its screenshot and names them", () =>
		Effect.gen(function* () {
			const fs = yield* FileSystem.FileSystem
			const folder = yield* fs.makeTempDirectoryScoped()
			const evidence = yield* folderEvidence(folder)
			const detail = yield* evidence.capture("slot-set")
			const into = detail.evidence ?? ""

			expect(detail.ocr).toBe(join(into, "main.ocr.json"))
			expect(detail["ocr AMS Materials Setting"]).toBe(join(into, "AMS_Materials_Setting.ocr.json"))
			expect(yield* fs.readFileString(join(into, "main.ocr.json"))).toBe(
				JSON.stringify(lines, null, "\t"),
			)
		}).pipe(
			Effect.scoped,
			Effect.provide(
				Layer.mergeAll(
					Layer.succeed(CuaDriver, driver),
					Layer.succeed(TextReader, TextReader.of({ read: () => Effect.succeed(lines) })),
					BunServices.layer,
				),
			),
		),
	)

	it.live("says the text is missing when Vision fails, and still saves the rest", () =>
		Effect.gen(function* () {
			const detail = yield* capture(
				TextReader.of({
					read: () => Effect.fail(new DriverError({ reason: "text recognition failed: boom" })),
				}),
			)

			expect(detail["missing ocr"]).toContain("boom")
			expect(detail.ocr).toBeUndefined()
			expect(detail.screenshot).toMatch(/main\.png$/u)
			expect(detail.tree).toMatch(/main\.tree\.md$/u)
		}),
	)
})
