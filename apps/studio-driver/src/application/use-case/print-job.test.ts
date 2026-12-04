import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import type { Command, CommandStatus } from "../../domain/models/command"
import { clickPoint } from "../../domain/services/screen-text"
import {
	dialogWindowId,
	downloadedPath,
	drawnPrintPlate,
	fakeStudioLayer,
	mainWindowId,
	makeFakeStudio,
	prepareTabTree,
	sendWindowId,
} from "../../test-support/fake-studio"
import {
	customizedPresetShot,
	sendBusyShot,
	sendOtherPrinterShot,
	sendSyncingShot,
	unsavedProjectShot,
} from "../../test-support/print-dialogs"
import { settled } from "../../test-support/settled-command"
import { checkStudio } from "./check-studio"
import { submitCommand } from "./submit-command"

const prepare: Command = {
	kind: "print-prepare",
	fileUrl: "https://spooled.example/files/hook.gcode.3mf?signature=abc",
	plate: 1,
}

const run = (command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	})

const messageOf = (status: CommandStatus) =>
	Option.match(status.error, { onNone: () => "", onSome: (error) => error.message })

const kindOf = (status: CommandStatus) =>
	Option.match(status.error, { onNone: () => "", onSome: (error) => error.kind })

const prepareIdOf = (status: CommandStatus) => Option.getOrElse(status.prepareId, () => "")

// The Send click lands on the centre of the Send text in the dialog's screenshot.
const sendClick = { windowId: sendWindowId, x: 672, y: 1281 }

describe("print-prepare", () => {
	it.live("opens the file, presses Print plate and reads the mapping from the dialog", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(status.mapping).toEqual(
				Option.some([
					{ filament: "PLA", colourHex: Option.some("#d32f2f"), slot: "A2" },
					{ filament: "PETG", colourHex: Option.some("#161616"), slot: "Ext" },
				]),
			)
			expect(Option.isSome(status.prepareId)).toBe(true)
			expect(studio.opened).toEqual([downloadedPath])
			expect(studio.presses).toEqual([2])
			expect(studio.clicks).toEqual([])
			expect(Option.isSome(studio.sendDialog)).toBe(true)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"switches Studio to the Device tab before loading, so a leftover print button is not taken for the new file",
		() => {
			const studio = makeFakeStudio({ tree: prepareTabTree })

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(studio.clicks).toEqual([{ windowId: mainWindowId, x: 803, y: 104 }])
				expect(studio.presses).toEqual([2])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live(
		"clicks Print plate where the screenshot shows it when Studio leaves it out of the tree, as on Linux",
		() => {
			const studio = makeFakeStudio({ printButtonDrawn: true })

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(Option.isSome(status.mapping)).toBe(true)
				expect(studio.presses).toEqual([])
				expect(studio.clicks).toEqual([{ windowId: mainWindowId, ...clickPoint(drawnPrintPlate) }])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("refuses a plate that is not the first sliced plate without opening anything", () => {
		const studio = makeFakeStudio({ slicedPlates: [1, 2] })

		return Effect.gen(function* () {
			const status = yield* run({ ...prepare, plate: 2 })

			expect(messageOf(status)).toBe(
				"Studio opens a file on its first sliced plate, 1, and the driver cannot pick plate 2",
			)
			expect(kindOf(status)).toBe("BadRequest")
			expect(studio.opened).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("refuses a plate the file did not slice", () => {
		const studio = makeFakeStudio({ slicedPlates: [1] })

		return Effect.gen(function* () {
			const status = yield* run({ ...prepare, plate: 3 })

			expect(messageOf(status)).toBe("The file has no sliced plate 3. Its sliced plates are: 1")
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("cancels Studio's unsaved project prompt and fails, so the owner's work is kept", () => {
		const studio = makeFakeStudio({
			loadDialog: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toMatch(/^Studio's open project has unsaved changes/u)
			expect(kindOf(status)).toBe("DialogOpen")
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 945, y: 314 }])
			expect(studio.presses).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("answers the customized preset note with OK and carries on", () => {
		const studio = makeFakeStudio({
			loadDialog: Option.some({ title: "Customized Preset", shot: customizedPresetShot }),
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 920, y: 314 }])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("closes the dialog and fails when it shows another printer", () => {
		const studio = makeFakeStudio({ sendShot: sendOtherPrinterShot })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe(
				"Studio's Send print job dialog does not show the printer talos",
			)
			expect(studio.keys).toEqual(["escape"])
			expect(studio.sendDialog).toEqual(Option.none())
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails when Studio keeps synchronizing with the printer", () => {
		const studio = makeFakeStudio({ sendShot: sendSyncingShot })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toMatch(/^Studio was still synchronizing with the printer/u)
			expect(kindOf(status)).toBe("NotConfirmed")
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("refuses to start while Studio already shows a send dialog", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			yield* run(prepare)

			const second = yield* run(prepare)

			expect(messageOf(second)).toBe("Studio already shows the Send print job dialog")
			expect(kindOf(second)).toBe("DialogOpen")
			expect(studio.opened).toEqual([downloadedPath])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("print-send", () => {
	it.live("presses Send in the prepared dialog and reports sent once Studio closes it", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-send", prepareId })

			expect(status).toEqual({
				state: "sent",
				error: Option.none(),
				mapping: Option.none(),
				prepareId: Option.none(),
			})
			expect(studio.clicks).toContainEqual(sendClick)

			const again = yield* run({ kind: "print-send", prepareId })

			expect(messageOf(again)).toMatch(/^No prepared print /u)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails without pressing Send when Studio says the printer is busy", () => {
		const studio = makeFakeStudio({ sendShot: sendBusyShot })

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-send", prepareId })

			expect(messageOf(status)).toBe("Studio cannot send: The printer is busy on other print job")
			expect(kindOf(status)).toBe("PrinterRefused")
			expect(studio.clicks).not.toContainEqual(sendClick)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"cancels Studio's pre-print check and reports its warning, leaving the print to cancel",
		() => {
			const studio = makeFakeStudio({ onSend: "preprint" })

			return Effect.gen(function* () {
				const prepareId = prepareIdOf(yield* run(prepare))
				const status = yield* run({ kind: "print-send", prepareId })

				expect(messageOf(status)).toBe("Studio's pre-print check warned, so nothing was sent")
				expect(status.error.pipe(Option.map((error) => error.detail))).toEqual(
					Option.some({
						dialog: "The nozzle type in the file differs from the printer's nozzle. Confirm Cancel",
						screenshot: "/evidence/print-send/main.png",
						tree: "/evidence/print-send/main.tree.md",
					}),
				)
				expect(studio.clicks).toContainEqual({ windowId: dialogWindowId, x: 895, y: 314 })
				expect(Option.isSome(studio.sendDialog)).toBe(true)

				const cancelled = yield* run({ kind: "print-cancel", prepareId })

				expect(cancelled.state).toBe("sent")
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("reports Studio's own failure to send", () => {
		const studio = makeFakeStudio({ onSend: "fails" })

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-send", prepareId })

			expect(messageOf(status)).toBe(
				"Studio answered: Failed to send the print job. Please try again.",
			)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails when the dialog was closed in Studio, and forgets the print", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))

			studio.sendDialog = Option.none()

			const status = yield* run({ kind: "print-send", prepareId })
			const cancel = yield* run({ kind: "print-cancel", prepareId })

			expect(messageOf(status)).toBe("Studio's Send print job dialog is no longer open")
			expect(messageOf(cancel)).toMatch(/^No prepared print /u)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("print-cancel", () => {
	it.live("closes the dialog with Escape and sends nothing", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-cancel", prepareId })

			expect(status.state).toBe("sent")
			expect(studio.keys).toEqual(["escape"])
			expect(studio.clicks).not.toContainEqual(sendClick)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails for a prepareId the driver never gave out", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			yield* run(prepare)

			const status = yield* run({ kind: "print-cancel", prepareId: "not-a-print" })

			expect(messageOf(status)).toBe(
				"No prepared print not-a-print: it was sent, cancelled, or replaced by a newer print-prepare",
			)
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("other commands while a print is prepared", () => {
	it.live("refuses Pause while the modal Send print job dialog is open", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			yield* run(prepare)

			studio.tree = studio.deviceTree

			const status = yield* run({ kind: "pause" })

			expect(messageOf(status)).toMatch(/^Studio shows the Send print job dialog/u)
			expect(studio.presses).toEqual([2])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("the self-check's print control", () => {
	it.live("reports print missing when the Studio program the driver opens files with is gone", () =>
		Effect.gen(function* () {
			const health = yield* checkStudio.pipe(
				Effect.provide(fakeStudioLayer(makeFakeStudio({ studioInstalled: false }))),
			)

			expect(health.controls.print).toBe("missing")
		}),
	)
})
