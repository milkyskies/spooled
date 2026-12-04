import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import type { Command, CommandStatus } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import {
	checkboxesOf,
	type FakeStudio,
	fakeStudioLayer,
	heldPresetsOf,
	linuxManagerRows,
	makeFakeStudio,
	managerFilamentTree,
	presetDownloadPath,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { deletedCount, presetRows, sameNames, tickedNames } from "./presets"
import { submitCommand } from "./submit-command"

const white = "GENESIS PLA+ 白 @BBL X2D 0.4 nozzle"
const black = "GENESIS PLA+ 黒 @BBL X2D 0.4 nozzle"
const clear = "eSUN ベーシック PETG クリア @BBL X2D 0.4 nozzle"

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const errorOf = (status: CommandStatus): Partial<Failure> =>
	Option.getOrElse(status.error, () => ({}))

const names = (studio: FakeStudio) => studio.presetFiles.map((preset) => preset.name)

// The saved tree's rows with the given presets ticked, as Studio might leave them from an earlier visit.
const rowsTicking = (ticked: ReadonlyArray<string>) =>
	checkboxesOf(managerFilamentTree).map((row) => ({ ...row, ticked: ticked.includes(row.label) }))

const positionOf = (label: string) =>
	checkboxesOf(managerFilamentTree).findIndex((row) => row.label === label)

describe("the Filament presets tab's rows", () => {
	it("count only the presets Studio holds, not the group rows or Select All", () => {
		const boxes = rowsTicking([white, "GENESIS PLA+ 白", "Select All"])
		const rows = presetRows(boxes, new Set([white, black]))

		expect(rows.map((row) => row.label)).toEqual([white, black])
		expect(tickedNames(rows)).toEqual([white])
		expect(sameNames([white, white], [white])).toBe(true)
		expect(sameNames([white], [white, black])).toBe(false)
	})
})

describe("Studio's delete confirmation", () => {
	it("names how many presets it is about to delete", () => {
		expect(deletedCount("1 Filament Preset will be deleted.")).toEqual(Option.some(1))
		expect(deletedCount("3 Filament Presets will be deleted.")).toEqual(Option.some(3))
		expect(deletedCount("Delete?")).toEqual(Option.none())
	})
})

describe("presets-delete", () => {
	// On 2026-12-03 Batch Preset Management opened with GENESIS PLA+ 黒 ticked while a throwaway preset was being deleted, and 黒 was lost from Studio.
	it.live("keeps a preset the window opened ticked, as GENESIS PLA+ 黒 was on 2026-12-03", () => {
		const studio = makeFakeStudio({ managerRows: rowsTicking([black]) })

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(status.state).toBe("sent")
			expect(names(studio)).toContain(black)
			expect(names(studio)).not.toContain(white)
		})
	})

	it.live(
		"presses Delete again while Studio's confirmation stays open, as it did on 2026-12-03",
		() => {
			const studio = makeFakeStudio({ confirmIgnores: 1 })

			return Effect.gen(function* () {
				const status = yield* run(studio, { kind: "presets-delete", names: [white] })

				expect(status.state).toBe("sent")
				expect(names(studio)).not.toContain(white)
				expect(names(studio)).toContain(black)
			})
		},
	)

	it.live("cancels when Studio's confirmation counts other presets than were asked", () => {
		const studio = makeFakeStudio()
		const before = names(makeFakeStudio())

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white, clear] })

			expect(errorOf(status)).toMatchObject({ kind: "SelectionMismatch" })
			expect(names(studio)).toEqual(before)
		})
	})

	it.live("fails as DriverCrashed when another preset vanished with the named one", () => {
		const studio = makeFakeStudio({ deleteAlsoRemoves: [black] })

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(errorOf(status)).toMatchObject({
				kind: "DriverCrashed",
				detail: { lost: black, asked: white },
			})
		})
	})

	it.live("ticks exactly the named preset, deletes it, and waits for its file to go", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(status.state).toBe("sent")
			expect(names(studio)).not.toContain(white)
			expect(names(studio)).toContain(black)
			expect(studio.menuPresses).toEqual(["File > Batch Preset Management"])
			expect(studio.toggles).toEqual([positionOf(white)])
			expect(Option.isNone(studio.manager)).toBe(true)
		})
	})

	it.live("clears a tick the window started with before ticking the named preset", () => {
		const studio = makeFakeStudio({ managerRows: rowsTicking([clear]) })

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(status.state).toBe("sent")
			expect(studio.toggles).toEqual([positionOf(clear), positionOf(white)])
			expect(names(studio)).toContain(clear)
			expect(names(studio)).not.toContain(white)
		})
	})

	it.live("unticks everything and deletes nothing when the window keeps another tick", () => {
		const studio = makeFakeStudio({
			managerRows: rowsTicking([clear]),
			stuckRows: new Set([positionOf(clear)]),
		})
		const before = names(makeFakeStudio())

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(errorOf(status)).toMatchObject({
				kind: "SelectionMismatch",
				retry: "after-fix",
				detail: { asked: white, ticked: `${white}, ${clear}` },
			})
			expect(names(studio)).toEqual(before)
			expect(studio.dialogTitle).not.toBe("Bambu Studio - Delete")
			expect(studio.toggles).toEqual([
				positionOf(clear),
				positionOf(white),
				positionOf(white),
				positionOf(clear),
			])
			expect(Option.isNone(studio.manager)).toBe(true)
		})
	})

	it.live("refuses a name Studio does not hold without opening anything", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: ["Not a preset"] })

			expect(errorOf(status)).toMatchObject({ kind: "BadRequest", retry: "after-fix" })
			expect(studio.menuPresses).toEqual([])
		})
	})

	it.live("fails when the preset's file is still there after the delete", () => {
		const studio = makeFakeStudio({ deleteKeepsFiles: true })

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [white] })

			expect(errorOf(status)).toMatchObject({
				kind: "NotConfirmed",
				detail: { remaining: white },
			})
		})
	})
})

const fileUrl = "https://spooled.example/api/preset-bundles/1/spooled.bbsflmt"

describe("presets-import", () => {
	it.live("fails as FileUnavailable, safe to repeat, when the bundle cannot be downloaded", () => {
		const studio = makeFakeStudio({ downloadFails: true })

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(errorOf(status)).toMatchObject({ kind: "FileUnavailable", retry: "safe" })
			expect(studio.menuPresses).toEqual([])
		})
	})

	it.live("opens the bundle from the panel's folder and checks Studio saved it", () => {
		const studio = makeFakeStudio({
			bundle: [{ name: "PLA new @BBL X2D 0.4 nozzle", settings: { nozzle_temperature: ["220"] } }],
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(status.state).toBe("sent")
			expect(names(studio)).toContain("PLA new @BBL X2D 0.4 nozzle")
			expect(studio.menuPresses).toEqual(["File > Import > Import Configs..."])
			expect(studio.removed).toEqual(["/fab/prints/spooled-presets-1.bbsflmt"])
			expect(Option.isNone(studio.dialog)).toBe(true)
		})
	})

	it.live("answers Yes to All when Studio already holds a preset of the same name", () => {
		const studio = makeFakeStudio({
			bundle: [{ name: white, settings: { nozzle_temperature: ["215"] } }],
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(status.state).toBe("sent")
			expect(studio.presetFiles.find((preset) => preset.name === white)?.settings).toEqual({
				nozzle_temperature: ["215"],
			})
		})
	})

	it.live("matches a preset Studio rewrote in its own way", () => {
		const studio = makeFakeStudio({
			bundle: [{ name: white, settings: { nozzle_temperature: "215.0" } }],
			saveAs: (preset) => ({ ...preset, settings: { nozzle_temperature: ["215", "215"] } }),
		})

		return Effect.gen(function* () {
			expect((yield* run(studio, { kind: "presets-import", fileUrl })).state).toBe("sent")
		})
	})

	it.live("fails saying what differs when Studio saved other settings", () => {
		const studio = makeFakeStudio({
			bundle: [{ name: white, settings: { nozzle_temperature: ["215"] } }],
			saveAs: (preset) => ({ ...preset, settings: { nozzle_temperature: ["230"] } }),
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(errorOf(status)).toMatchObject({
				kind: "NotConfirmed",
				detail: { missing: "none", differing: `${white} (nozzle_temperature)` },
			})
		})
	})

	it.live("cancels the panel when it shows a folder Studio does not remember", () => {
		const studio = makeFakeStudio({
			bundle: [{ name: "PLA new @BBL X2D 0.4 nozzle", settings: {} }],
			panelFolders: [],
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(errorOf(status)).toMatchObject({ kind: "BadRequest" })
			expect(Option.isNone(studio.panel)).toBe(true)
			expect(studio.placed).toEqual([])
		})
	})
})

// On Linux the File menu is painted, Import Configs opens GTK's chooser, which takes a path, and the manager's rows are AT-SPI toggle buttons named by the label after them.
describe("presets on Linux", () => {
	const linuxStudio = (overrides: Partial<FakeStudio> = {}) =>
		makeFakeStudio({
			linux: true,
			managerRows: linuxManagerRows(),
			presetFiles: heldPresetsOf(linuxManagerRows()),
			...overrides,
		})

	const linuxPosition = (label: string) =>
		linuxManagerRows().findIndex((row) => row.label === label)

	const probe = "spooled probe delete me @BBL X2D 0.4 nozzle"

	it.live("imports the bundle by its absolute path in GTK's chooser, with nothing copied", () => {
		const studio = linuxStudio({
			bundle: [{ name: "PLA new @BBL X2D 0.4 nozzle", settings: { nozzle_temperature: ["220"] } }],
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(status.state).toBe("sent")
			expect(studio.menuPresses).toEqual(["File > Import > Import Configs..."])
			expect(studio.chosen).toEqual([presetDownloadPath])
			expect(studio.placed).toEqual([])
			expect(studio.removed).toEqual([])
			expect(names(studio)).toContain("PLA new @BBL X2D 0.4 nozzle")
			expect(Option.isNone(studio.dialog)).toBe(true)
		})
	})

	it.live("answers Overwrite config with Yes to All and Import result with OK", () => {
		const studio = linuxStudio({
			bundle: [{ name: probe, settings: { nozzle_temperature: ["230"] } }],
		})

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-import", fileUrl })

			expect(status.state).toBe("sent")
			expect(studio.presetFiles.find((preset) => preset.name === probe)?.settings).toEqual({
				nozzle_temperature: ["230"],
			})
		})
	})

	it.live(
		"reads the manager's rows from the AT-SPI dump: the presets, their groups and Select All",
		() =>
			Effect.sync(() => {
				const rows = linuxManagerRows()

				expect(rows.length).toBe(17)
				expect(rows.at(-1)?.label).toBe("Select All")
				expect(rows.filter((row) => row.ticked)).toEqual([])
				expect(heldPresetsOf(rows).map((preset) => preset.name)).toContain(probe)
			}),
	)

	it.live(
		"unticks the preset the window opened with, ticks exactly the named one, deletes it and closes the manager",
		() => {
			const rows = linuxManagerRows().map((row) => ({ ...row, ticked: row.label === black }))
			const studio = linuxStudio({ managerRows: rows })

			return Effect.gen(function* () {
				const status = yield* run(studio, { kind: "presets-delete", names: [probe] })

				expect(status.state).toBe("sent")
				expect(studio.menuPresses).toEqual(["File > Batch Preset Management"])
				expect(studio.toggles).toEqual([linuxPosition(black), linuxPosition(probe)])
				expect(names(studio)).not.toContain(probe)
				expect(names(studio)).toContain(black)
				expect(Option.isNone(studio.manager)).toBe(true)
			})
		},
	)

	it.live("refuses with SelectionMismatch and deletes nothing when a row will not untick", () => {
		const rows = linuxManagerRows().map((row) => ({ ...row, ticked: row.label === black }))
		const studio = linuxStudio({ managerRows: rows, stuckRows: new Set([linuxPosition(black)]) })
		const before = heldPresetsOf(linuxManagerRows()).map((preset) => preset.name)

		return Effect.gen(function* () {
			const status = yield* run(studio, { kind: "presets-delete", names: [probe] })

			expect(errorOf(status)).toMatchObject({ kind: "SelectionMismatch" })
			expect(names(studio)).toEqual(before)
			expect(Option.isNone(studio.manager)).toBe(true)
		})
	})
})
