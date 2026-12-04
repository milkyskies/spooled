import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { parseAxTree } from "../../domain/models/ax-element"
import type { Command, CommandStatus } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import { findFeedButton, findSlotsOnScreen } from "../../domain/services/screen-text"
import {
	deviceIdleTree,
	deviceIdleWideShot,
	type FakeStudio,
	fakeStudioLayer,
	mainWindowId,
	makeFakeStudio,
	type Shot,
} from "../../test-support/fake-studio"
import { paint } from "../../test-support/paint"
import { settled } from "../../test-support/settled-command"
import { checkStudio } from "./check-studio"
import { findSlotButton } from "./slot-button"
import { submitCommand } from "./submit-command"

const greyedHelp =
	'help="Choose an AMS slot then press "Load" or "Unload" button to automatically load or unload filament." DISABLED'

// The idle Device page once a slot is selected. Studio enables Load and Unload then; the real page has not been seen with a slot selected.
const slotSelectedTree = deviceIdleTree.replaceAll(greyedHelp, "")

const loadIndex = 95
const unloadIndex = 94

const idleStudio = (overrides: Partial<FakeStudio> = {}) =>
	makeFakeStudio({
		pressOpensSetting: false,
		tree: deviceIdleTree,
		deviceTree: deviceIdleTree,
		treeOnPress: new Map([
			[73, slotSelectedTree],
			[76, slotSelectedTree],
			[85, slotSelectedTree],
		]),
		...overrides,
	})

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const errorOf = (status: { readonly error: Option.Option<unknown> }) =>
	Option.getOrUndefined(status.error)

const heatConfirmation: Shot = {
	png: new Uint8Array(2),
	width: 800,
	height: 200,
	lines: [
		{
			text: "The nozzle will heat up to load the filament.",
			x: 100,
			y: 50,
			width: 500,
			height: 30,
		},
		{ text: "Confirm", x: 500, y: 150, width: 80, height: 30 },
		{ text: "Cancel", x: 650, y: 150, width: 100, height: 30 },
	],
}

const refusal: Shot = {
	png: new Uint8Array(3),
	width: 800,
	height: 200,
	lines: [
		{ text: "The filament is not in the slot.", x: 100, y: 50, width: 500, height: 30 },
		{ text: "OK", x: 500, y: 150, width: 60, height: 30 },
	],
}

describe("the slot buttons on the Device page", () => {
	const elements = parseAxTree(deviceIdleTree)

	it("picks the slot itself, not its name above it", () => {
		expect(findSlotButton(elements, "A1")).toEqual(Option.some({ index: 73, title: "A1" }))
		expect(findSlotButton(elements, "A2")).toEqual(Option.some({ index: 76, title: "A2 PETG" }))
		expect(findSlotButton(elements, "Ext")).toEqual(Option.some({ index: 85, title: "Ext PLA" }))
	})
})

describe("a slot-load command", () => {
	it.live("selects the slot, presses Load and reports sent", () =>
		Effect.gen(function* () {
			const studio = idleStudio()
			const status = yield* run(studio, { kind: "slot-load", slot: "A2" })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([76, loadIndex])
		}),
	)

	it.live(
		"closes Materials Setting with Escape when pressing the slot opens it, then presses Load",
		() =>
			Effect.gen(function* () {
				const studio = idleStudio({ pressOpensSetting: true })
				const status = yield* run(studio, { kind: "slot-load", slot: "A2" })

				expect(status.state).toBe("sent")
				expect(studio.keys).toEqual(["escape"])
				expect(Option.isNone(studio.setting)).toBe(true)
				expect(studio.slotsSent).toEqual([])
				expect(studio.presses).toEqual([76, loadIndex])
			}),
	)

	it.live("answers Studio's confirmation with its Confirm button", () =>
		Effect.gen(function* () {
			const studio = idleStudio({ dialogOnPress: new Map([[loadIndex, heatConfirmation]]) })
			const status = yield* run(studio, { kind: "slot-load", slot: "A2" })

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: 31600, x: 540, y: 165 }])
		}),
	)

	it.live("fails with Studio's words when it answers with a message", () =>
		Effect.gen(function* () {
			const studio = idleStudio({ dialogOnPress: new Map([[loadIndex, refusal]]) })
			const status = yield* run(studio, { kind: "slot-load", slot: "A2" })

			expect(errorOf(status)).toMatchObject({
				kind: "PrinterRefused",
				message: "Studio answered: The filament is not in the slot. OK",
				retry: "after-fix",
			})
		}),
	)

	it.live("refuses without pressing Load while Studio greys it out", () =>
		Effect.gen(function* () {
			const studio = idleStudio({ treeOnPress: new Map() })
			const status = yield* run(studio, { kind: "slot-load", slot: "A3" })

			expect(errorOf(status)).toMatchObject({
				kind: "PrinterRefused",
				message:
					'Studio shows Load greyed out for A3: Choose an AMS slot then press "Load" or "Unload" button to automatically load or unload filament.',
				retry: "after-fix",
			})
			expect(studio.presses).toEqual([79])
		}),
	)

	it.live("refuses while a print runs, as Studio does", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, { kind: "slot-load", slot: "A1" })

			expect(errorOf(status)).toMatchObject({
				kind: "PrinterRefused",
				message: "Studio shows Load greyed out for A1: The printer is busy with another print job.",
			})
			expect(studio.presses).toEqual([74])
		}),
	)

	it.live("fails as a missing control when the Device page lists no such slot", () =>
		Effect.gen(function* () {
			const withoutExt = deviceIdleTree.replace('AXButton "Ext PLA" (Ext PLA)', "AXGroup")
			const studio = idleStudio({ tree: withoutExt, deviceTree: withoutExt })
			const status = yield* run(studio, { kind: "slot-load", slot: "Ext" })

			expect(errorOf(status)).toMatchObject({
				kind: "ControlMissing",
				message: "Studio's Device tab shows no slot Ext",
				retry: "never",
			})
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("refuses at once while the driver holds another command", () =>
		Effect.gen(function* () {
			const studio = idleStudio()
			const layer = fakeStudioLayer(studio)
			const outcome = yield* Effect.gen(function* () {
				yield* submitCommand({ kind: "slot-load", slot: "A2" })

				return yield* submitCommand({ kind: "slot-unload", slot: "A2" }).pipe(Effect.flip)
			}).pipe(Effect.provide(layer))

			expect(outcome._tag).toBe("CommandBusy")
		}),
	)
})

describe("a slot-unload command", () => {
	it.live("selects the slot and presses Unload", () =>
		Effect.gen(function* () {
			const studio = idleStudio()
			const status = yield* run(studio, { kind: "slot-unload", slot: "Ext" })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([85, unloadIndex])
		}),
	)
})

// The Linux Device page: slots, Load and Unload are painted, so the driver reads them from the screenshot.
describe("a slot-load command on Linux", () => {
	const linuxStudio = (overrides: Partial<FakeStudio> = {}) =>
		makeFakeStudio({
			linux: true,
			mainBounds: Option.some({ width: 1918, height: 1050 }),
			tree: deviceIdleTree,
			deviceTree: deviceIdleTree,
			mainShot: deviceIdleWideShot,
			...overrides,
		})

	const slotAt = (slot: "A2" | "A3" | "Ext") => {
		const at = findSlotsOnScreen(deviceIdleWideShot.lines).get(slot)?.at

		return { windowId: mainWindowId, x: at?.x ?? -1, y: at?.y ?? -1 }
	}

	const loadButton = Option.getOrThrow(findFeedButton(deviceIdleWideShot.lines, "Load"))
	const loadAt = {
		windowId: mainWindowId,
		x: Math.round(loadButton.x + loadButton.width / 2),
		y: Math.round(loadButton.y + loadButton.height / 2),
	}

	// Load as Studio would draw it enabled: the fill is no longer its greyed rgb(206, 206, 206).
	const loadEnabled: Shot = {
		...deviceIdleWideShot,
		png: paint(deviceIdleWideShot.png, { x: 1814, y: 668, width: 82, height: 36 }, [0, 174, 66]),
	}

	const failureOf = (status: CommandStatus): Partial<Failure> =>
		Option.getOrElse(status.error, () => ({}))

	it.live(
		"refuses a greyed Load as PrinterRefused after selecting the slot's box, and never presses Load",
		() =>
			Effect.gen(function* () {
				const studio = linuxStudio()
				const status = yield* run(studio, { kind: "slot-load", slot: "A3" })

				expect(status.state).toBe("failed")
				expect(failureOf(status)).toMatchObject({
					kind: "PrinterRefused",
					message: "Studio shows Load greyed out for A3",
				})
				expect(studio.clicks).toEqual([slotAt("A3")])
				expect(studio.presses).toEqual([])
			}),
	)

	it.live("clicks the slot's material box, not its name, then Load when Load is enabled", () =>
		Effect.gen(function* () {
			const studio = linuxStudio({ mainShot: loadEnabled })
			const status = yield* run(studio, { kind: "slot-load", slot: "Ext" })
			const name = deviceIdleWideShot.lines.find((line) => line.text === "Ext")

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([slotAt("Ext"), loadAt])
			expect(
				studio.clicks.some(
					(click) =>
						name !== undefined &&
						click.x >= name.x &&
						click.x <= name.x + name.width &&
						click.y >= name.y &&
						click.y <= name.y + name.height,
				),
			).toBe(false)
		}),
	)

	it.live(
		"closes Materials Setting with Escape when the slot's box opens it, then presses Load",
		() =>
			Effect.gen(function* () {
				const studio = linuxStudio({ mainShot: loadEnabled, drawnSlotOpensSetting: true })
				const status = yield* run(studio, { kind: "slot-load", slot: "A2" })

				expect(status.state).toBe("sent")
				expect(studio.keys).toEqual(["escape"])
				expect(studio.slotsSent).toEqual([])
				expect(studio.clicks).toEqual([slotAt("A2"), loadAt])
			}),
	)

	it.live(
		"fails as ControlMissing when the slot's name or its box is not read, and clicks nothing",
		() =>
			Effect.gen(function* () {
				const noName = linuxStudio({
					mainShot: {
						...deviceIdleWideShot,
						lines: deviceIdleWideShot.lines.filter((line) => line.text !== "A3"),
					},
				})
				const noBox = linuxStudio({
					mainShot: {
						...deviceIdleWideShot,
						lines: deviceIdleWideShot.lines.filter((line) => line.text !== "PLA"),
					},
				})
				const withoutName = yield* run(noName, { kind: "slot-load", slot: "A3" })
				const withoutBox = yield* run(noBox, { kind: "slot-unload", slot: "Ext" })

				expect(failureOf(withoutName).kind).toBe("ControlMissing")
				expect(failureOf(withoutBox).kind).toBe("ControlMissing")
				expect([...noName.clicks, ...noBox.clicks]).toEqual([])
			}),
	)

	it.live("reports slots, Load and Unload found in /health from the painted page", () =>
		Effect.gen(function* () {
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(linuxStudio())))

			expect(health.controls).toMatchObject({ slots: "found", load: "found", unload: "found" })
		}),
	)
})
