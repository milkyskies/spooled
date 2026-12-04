import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import type { Command, CommandStatus } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import type { FilamentPreset } from "../../domain/services/preset-files"
import {
	deviceSlotsShot,
	deviceSlotsTree,
	type FakeStudio,
	fakeStudioLayer,
	mainWindowId,
	makeFakeStudio,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { checkStudio } from "./check-studio"
import { aliasOf, rowCandidates, vendorOf } from "./slot-set"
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

// The Device tab of 2026-12-04, its screenshot 2984 pixels across a 1492 point window.
const slotStudio = (overrides: Partial<FakeStudio> = {}) =>
	makeFakeStudio({
		tree: deviceSlotsTree,
		deviceTree: deviceSlotsTree,
		mainShot: deviceSlotsShot,
		mainWidth: Option.some(1492),
		presetFiles: held,
		...overrides,
	})

const withoutLines = (tree: string, pattern: RegExp) =>
	tree
		.split("\n")
		.filter((line) => !pattern.test(line))
		.join("\n")

const mainClicks = (studio: FakeStudio) =>
	studio.clicks.filter((click) => click.windowId === mainWindowId).map(({ x, y }) => ({ x, y }))

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const errorOf = (status: CommandStatus): Partial<Failure> =>
	Option.getOrElse(status.error, () => ({}))

const setA2 = { kind: "slot-set", slot: "A2", preset: black } as const
const setA3 = { kind: "slot-set", slot: "A3", preset: black } as const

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

describe("slot-set", () => {
	it.live(
		"opens the slot's pencil, picks the preset under its brand, checks Studio's field, and confirms",
		() => {
			const studio = slotStudio()

			return Effect.gen(function* () {
				const status = yield* run(studio, setA2)

				expect(status.state).toBe("sent")
				expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
				expect(studio.refreshedSlots).toEqual([])
				expect(Option.isNone(studio.setting)).toBe(true)
				expect(Option.isNone(studio.picker)).toBe(true)
			})
		},
	)

	it.live("confirms straight away when the slot already shows the preset", () => {
		const studio = slotStudio({ slotFilaments: new Map([["A2", aliasOf(black)]]) })

		return Effect.gen(function* () {
			expect((yield* run(studio, setA2)).state).toBe("sent")
			expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
		})
	})

	it.live("fails as ControlMissing when the pencil does not open AMS Materials Setting", () => {
		const studio = slotStudio({ pencilOpens: false })

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(errorOf(status)).toMatchObject({ kind: "ControlMissing", retry: "never" })
			expect(studio.slotsSent).toEqual([])
		})
	})

	it.live(
		"sets A3 from the real Device tab: presses the slot, not its name, and clicks its pencil",
		() => {
			const studio = slotStudio()

			return Effect.gen(function* () {
				const status = yield* run(studio, setA3)

				expect(status.state).toBe("sent")
				expect(studio.presses).toEqual([79])
				// The second PETG's centre (2136, 1163), 22 points at 2 pixels a point below.
				expect(mainClicks(studio)).toEqual([{ x: 2136, y: 1207 }])
				expect(studio.refreshedSlots).toEqual([])
				expect(studio.slotsSent).toEqual([{ slot: "A3", filament: aliasOf(black) }])
			})
		},
	)

	it.live("sets A2 under the first PETG by x", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, setA2)

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([76])
			expect(mainClicks(studio)).toEqual([{ x: 2008, y: 1210 }])
			expect(studio.refreshedSlots).toEqual([])
			expect(studio.slotsSent).toEqual([{ slot: "A2", filament: aliasOf(black) }])
		})
	})

	it.live("sets Ext under its PLA", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { ...setA2, slot: "Ext" })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([85])
			expect(mainClicks(studio)).toEqual([{ x: 2643, y: 1211 }])
			expect(studio.refreshedSlots).toEqual([])
			expect(studio.slotsSent).toEqual([{ slot: "Ext", filament: aliasOf(black) }])
		})
	})

	it.live(
		"fails as ControlMissing without a press when the tree lists no button for the slot",
		() => {
			const tree = withoutLines(deviceSlotsTree, /AXButton "A3( PETG)?"/u)
			const studio = slotStudio({ tree, deviceTree: tree })

			return Effect.gen(function* () {
				const status = yield* run(studio, setA3)

				expect(errorOf(status)).toMatchObject({
					kind: "ControlMissing",
					message: "Studio's Device tab shows no slot A3",
					detail: { slots: "A1, A2 PETG, A4, Ext PLA" },
				})
				expect(studio.presses).toEqual([])
				expect(studio.clicks).toEqual([])
			})
		},
	)

	it.live("fails as PrinterRefused without a press when the slot is empty", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const status = yield* run(studio, { ...setA2, slot: "A1" })

			expect(errorOf(status)).toMatchObject({
				kind: "PrinterRefused",
				message: "Studio shows A1 empty and offers no pencil for it",
				fix: "Put a spool in A1, then set it again",
			})
			expect(studio.presses).toEqual([])
			expect(studio.clicks).toEqual([])
		})
	})

	it.live(
		"fails as ControlMissing without clicking a pencil when the screenshot shows fewer PETG than the tree",
		() => {
			const studio = slotStudio({
				mainShot: {
					...deviceSlotsShot,
					png: new Uint8Array(deviceSlotsShot.png),
					lines: deviceSlotsShot.lines.filter((line) => !(line.text === "PETG" && line.x === 2099)),
				},
			})

			return Effect.gen(function* () {
				const status = yield* run(studio, setA3)

				expect(errorOf(status)).toMatchObject({
					kind: "ControlMissing",
					message: "Studio's Device tab lists 2 PETG slots but its screenshot shows 1",
				})
				expect(Option.getOrUndefined(status.error)?.detail?.read).toContain("PLA")
				expect(mainClicks(studio)).toEqual([])
				expect(studio.slotsSent).toEqual([])
			})
		},
	)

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
	const health = (studio: FakeStudio) => checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

	it.live("finds the slots in the Device tab's tree and the preset menu items", () => {
		const studio = slotStudio()

		return Effect.gen(function* () {
			const checked = yield* health(studio)

			expect(checked.controls.slots).toBe("found")
			expect(checked.controls.presets).toBe("found")
			expect(studio.clicks).toEqual([])
		})
	})

	it.live("finds the slots from the tree when Vision reads no text", () => {
		const studio = slotStudio({
			mainShot: { ...deviceSlotsShot, png: new Uint8Array(deviceSlotsShot.png), lines: [] },
		})

		return Effect.gen(function* () {
			expect((yield* health(studio)).controls.slots).toBe("found")
		})
	})

	it.live("misses the slots when the tree has no slot buttons, whatever Vision reads", () => {
		const tree = withoutLines(deviceSlotsTree, /AXButton "(A\d|Ext)\b/u)
		const studio = slotStudio({ tree, deviceTree: tree })

		return Effect.gen(function* () {
			expect((yield* health(studio)).controls.slots).toBe("missing")
		})
	})
})
