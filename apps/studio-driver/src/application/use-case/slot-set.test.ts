import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { parseAxTree } from "../../domain/models/ax-element"
import type { Command, CommandStatus } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import type { FilamentPreset } from "../../domain/services/preset-files"
import { findSlotsOnScreen } from "../../domain/services/screen-text"
import {
	deviceA2BlackShot,
	deviceAllEmptyShot,
	deviceIdleTree,
	deviceIdleWideShot,
	deviceSlotSetTree,
	type FakeStudio,
	fakeStudioLayer,
	mainWindowId,
	makeFakeStudio,
	realSlotFrames,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { checkStudio } from "./check-studio"
import { findSlotButton } from "./slot-button"
import { aliasOf, filamentField, pencilPoint, rowCandidates, vendorOf } from "./slot-set"
import { submitCommand } from "./submit-command"

const black = "ELEGOO 高速 PETG ブラック @BBL X2D 0.4 nozzle"
const white = "ELEGOO 高速 PETG ホワイト @BBL X2D 0.4 nozzle"
const genesis = "GENESIS PLA+ 白 @BBL X2D 0.4 nozzle"

const preset = (name: string, vendor: string): FilamentPreset => ({
	name,
	settings: { filament_vendor: [vendor], filament_id: "P7f49cd9" },
})

// White comes first, so picking black by its Latin words alone would take white.
const held = [preset(white, "ELEGOO"), preset(black, "ELEGOO"), preset(genesis, "GENESIS")]

const slotStudio = (overrides: Partial<FakeStudio> = {}) =>
	makeFakeStudio({
		tree: deviceSlotSetTree,
		deviceTree: deviceSlotSetTree,
		presetFiles: held,
		...overrides,
	})

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const errorOf = (status: CommandStatus): Partial<Failure> =>
	Option.getOrElse(status.error, () => ({}))

const setA2 = { kind: "slot-set", slot: "A2", preset: black } as const

describe("the names slot-set looks for", () => {
	it("drops the printer and nozzle from a preset's name, as Studio's slot dialog does", () => {
		expect(aliasOf(black)).toBe("ELEGOO 高速 PETG ブラック")
	})

	it("groups a preset under its vendor, or Other", () => {
		expect(vendorOf(preset(black, "ELEGOO"))).toBe("ELEGOO")
		expect(vendorOf({ name: black, settings: {} })).toBe("Other")
	})

	it("counts every row with the alias's Latin words, top first, when Vision misreads the Japanese", () => {
		const row = (text: string, y: number) => ({ text, x: 0, y, width: 100, height: 20 })
		const rows = rowCandidates(
			[row("ELEGOO # PETG #", 140), row("ELEGOO # PETG #", 100), row("ELEGOO TPU 95A #", 180)],
			aliasOf(black),
		)

		expect(rows.map((each) => each.y)).toEqual([100, 140])
	})
})

describe("the slot on the real Device tab", () => {
	const elements = parseAxTree(deviceSlotSetTree)

	it("finds the slot's button below its name, whether the slot holds a spool or not", () => {
		expect(findSlotButton(elements, "A2")).toEqual(Option.some({ index: 29, title: "A2 PETG" }))
		expect(findSlotButton(elements, "A1")).toEqual(Option.some({ index: 26, title: "A1" }))
		expect(findSlotButton(elements, "Ext")).toEqual(Option.some({ index: 38, title: "Ext PLA" }))
	})

	it("puts the pencil under the material's name, where the real screenshot draws it", () => {
		const screenshot = { png: new Uint8Array(), width: 2984, height: 1858 }
		const [a2] = realSlotFrames.get("A2 PETG") ?? []

		expect(
			Option.flatMap(Option.fromNullishOr(a2), (frame) => pencilPoint(frame, screenshot, 1492)),
		).toEqual(Option.some({ x: 2014, y: 1210 }))
	})

	it("finds no pencil on a frame too short to hold one", () => {
		const screenshot = { png: new Uint8Array(), width: 2984, height: 1858 }

		expect(pencilPoint({ x: 930, y: 507, width: 28, height: 28 }, screenshot, 1492)).toEqual(
			Option.none(),
		)
	})
})

describe("slot-set", () => {
	it.live(
		"opens the slot's pencil, picks the preset under its brand, checks Studio's field, and confirms",
		() => {
			const studio = slotStudio()

			return Effect.gen(function* () {
				const status = yield* run(studio, setA2)

				expect(status.state).toBe("sent")
				expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
				expect(studio.presses[0]).toBe(29)
				expect(studio.refreshedSlots).toEqual([])
				expect(Option.isNone(studio.setting)).toBe(true)
				expect(Option.isNone(studio.picker)).toBe(true)
			})
		},
	)

	it.live("clicks the pencil from the button's frame when pressing the slot opens nothing", () => {
		const studio = slotStudio({ pressOpensSetting: false })

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(status.state).toBe("sent")
			expect(studio.clicks[0]?.windowId).toBe(mainWindowId)
			expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
		})
	})

	it.live("confirms straight away when the slot already shows the preset", () => {
		const studio = slotStudio({ slotFilaments: new Map([["A2", aliasOf(black)]]) })

		return Effect.gen(function* () {
			expect((yield* run(studio, setA2)).state).toBe("sent")
			expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
		})
	})

	it.live("fails as ControlMissing when the pencil does not open Materials Setting", () => {
		const studio = slotStudio({ pencilOpens: false, pressOpensSetting: false })

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(errorOf(status)).toMatchObject({ kind: "ControlMissing", retry: "never" })
			expect(studio.slotsSent).toEqual([])
		})
	})

	it.live("fails as ControlMissing when the Device tab shows no such slot", () => {
		const withoutA2 = deviceSlotSetTree
			.split("\n")
			.filter((line) => !/"A2( PETG)?"/u.test(line))
			.join("\n")
		const studio = slotStudio({ tree: withoutA2, deviceTree: withoutA2 })

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(errorOf(status)).toMatchObject({ kind: "ControlMissing" })
			expect(studio.clicks).toEqual([])
			expect(studio.presses).toEqual([])
		})
	})

	it.live("fails as ControlMissing, without a click, when the empty slot shows no pencil", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { ...setA2, slot: "A1" })

			expect(errorOf(status)).toMatchObject({ kind: "ControlMissing" })
			expect(studio.presses).toEqual([26])
			expect(studio.clicks).toEqual([])
		})
	})

	it.live(
		"fails as PrinterRefused and closes the dialog when Studio will not change a slot while printing",
		() => {
			const studio = slotStudio({ settingRefuses: true })

			return Effect.gen(function* () {
				const status = yield* run(studio, setA2)

				expect(errorOf(status)).toMatchObject({ kind: "PrinterRefused", retry: "after-fix" })
				expect(studio.slotsSent).toEqual([])
			})
		},
	)

	it.live("fails as DialogOpen when Studio keeps the dialog open after Confirm", () => {
		const studio = slotStudio({ confirmKeepsOpen: true })

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(errorOf(status)).toMatchObject({ kind: "DialogOpen" })
		})
	})

	it.live("refuses a preset Studio does not hold before touching the Device tab", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { ...setA2, preset: "Not a preset @BBL X2D 0.4 nozzle" })

			expect(errorOf(status)).toMatchObject({ kind: "BadRequest" })
			expect(studio.clicks).toEqual([])
		})
	})
})

describe("the self-check's slot and preset controls", () => {
	it.live("finds the slots by their names on the Device tab and the preset menu items", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health.controls.slots).toBe("found")
			expect(health.controls.presets).toBe("found")
			expect(studio.clicks).toEqual([])
		})
	})
})

// The Linux Device page is painted, so slot-set finds the slot's box and its material from the screenshot.
describe("a slot-set command on Linux", () => {
	const linuxStudio = (overrides: Partial<FakeStudio> = {}) =>
		slotStudio({
			linux: true,
			mainBounds: Option.some({ width: 1918, height: 1050 }),
			tree: deviceIdleTree,
			deviceTree: deviceIdleTree,
			mainShot: deviceIdleWideShot,
			...overrides,
		})

	it.live(
		"fails as PrinterRefused, with nothing clicked or pressed, when Studio shows the slot empty, as A2 on 2026-12-04",
		() => {
			const studio = linuxStudio({ mainShot: deviceAllEmptyShot })

			return Effect.gen(function* () {
				const status = yield* run(studio, setA2)

				expect(errorOf(status)).toMatchObject({
					kind: "PrinterRefused",
					retry: "after-fix",
					message: "Studio shows A2 empty, so its filament cannot be set",
					fix: "Put a spool in A2 first, then set its filament again",
				})
				expect(studio.clicks).toEqual([])
				expect(studio.presses).toEqual([])
				expect(studio.slotsSent).toEqual([])
			})
		},
	)

	it.live("clicks the box of a slot that holds a spool, never its name", () => {
		const studio = linuxStudio({ pencilOpens: false })
		const a2 = Option.getOrThrow(
			Option.fromNullishOr(findSlotsOnScreen(deviceIdleWideShot.lines).get("A2")),
		)
		const pencil = Option.getOrThrow(a2.pencil)

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(errorOf(status)).toMatchObject({ kind: "ControlMissing" })
			expect(studio.clicks).toEqual([
				{ windowId: mainWindowId, x: a2.at.x, y: a2.at.y },
				{ windowId: mainWindowId, x: pencil.x, y: pencil.y },
			])
			expect(studio.presses).toEqual([])
		})
	})

	it.live(
		"clicks A2's pencil when its box only selects it, as on ceres at 17:21 on 2026-12-04, and confirms the preset A2 holds",
		() => {
			const studio = linuxStudio({
				mainShot: deviceA2BlackShot,
				slotFilaments: new Map([["A2", aliasOf(black)]]),
			})
			const a2 = Option.getOrThrow(
				Option.fromNullishOr(findSlotsOnScreen(deviceA2BlackShot.lines).get("A2")),
			)
			const pencil = Option.getOrThrow(a2.pencil)

			return Effect.gen(function* () {
				const status = yield* run(studio, setA2)

				expect(status.state).toBe("sent")
				expect(studio.clicks.slice(0, 2)).toEqual([
					{ windowId: mainWindowId, x: a2.at.x, y: a2.at.y },
					{ windowId: mainWindowId, x: pencil.x, y: pencil.y },
				])
				expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
				expect(Option.isNone(studio.setting)).toBe(true)
			})
		},
	)
})

describe("the Filament field in Materials Setting", () => {
	const line = (text: string, x: number, width: number) => ({ text, x, y: 40, width, height: 16 })

	it("takes the value to the right of a Filament label", () => {
		const value = line("Generic PLA", 120, 90)

		expect(filamentField([line("Filament", 20, 60), value])).toEqual(Option.some(value))
	})

	it("takes the value part of one line when OCR joins the label and the value, as on 2026-12-11", () => {
		const field = filamentField([
			line("Filament Generic PLA", 20, 200),
			line("Nozzle Temperature: 190-240 ℃", 20, 220),
		])

		expect(Option.map(field, (found) => found.text)).toEqual(Option.some("Generic PLA"))
		expect(Option.map(field, (found) => found.x)).toEqual(Option.some(20 + 200 * (9 / 20)))
		expect(Option.map(field, (found) => found.width)).toEqual(Option.some(200 * (11 / 20)))
	})

	it("finds none in a dialog without a Filament line", () => {
		expect(filamentField([line("Nozzle Temperature: 190-240 ℃", 20, 220)])).toEqual(Option.none())
	})
})
