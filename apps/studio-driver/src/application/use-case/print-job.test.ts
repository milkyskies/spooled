import { dirname } from "node:path"
import { describe, expect, it } from "@effect/vitest"
import { Duration, Effect, Option } from "effect"
import type { Command, CommandStatus } from "../../domain/models/command"
import { clickPoint, dialogText, type TextLine } from "../../domain/services/screen-text"
import {
	dialogWindowId,
	downloadedPath,
	drawnPrintPlate,
	type FakeDialog,
	type FakeStudio,
	fakeStudioLayer,
	filamentGroupingShot,
	groupingNoButtonsShot,
	groupingNoOkShot,
	loadFailedShot,
	loadingWindowId,
	mainWindowId,
	makeFakeStudio,
	noGeometryShot,
	platerPrintLine,
	platerSliceLine,
	prepareTabTree,
	sendWindowId,
	slicingQuestionShot,
	taskCanceledShot,
	toastWindowId,
	unsavedPromptBlackShot,
	unsavedPromptShot,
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

// The folder the fake downloads into is the folder the driver treats as its own.
process.env.STUDIO_DRIVER_PRINTS_PATH = dirname(downloadedPath)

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
			expect(Option.map(status.error, (error) => error.detail?.mainTitle)).toEqual(
				Option.some("holder"),
			)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"answers No to the unsaved project prompt of a project the driver opened itself, and carries on",
		() => {
			const studio = makeFakeStudio({
				recorded: [
					{
						project: "holder",
						path: `${dirname(downloadedPath)}/holder.gcode.3mf`,
						openedAt: "2026-12-06T05:29:00.000Z",
					},
				],
				loadDialog: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
			})

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 820, y: 314 }])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("cancels the prompt when the recorded project is not the one the window shows", () => {
		const studio = makeFakeStudio({
			recorded: [
				{
					project: "other",
					path: `${dirname(downloadedPath)}/other.gcode.3mf`,
					openedAt: "2026-12-06T05:29:00.000Z",
				},
			],
			loadDialog: Option.some({ title: "Bambu Studio - Save", shot: unsavedProjectShot }),
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("DialogOpen")
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 945, y: 314 }])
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
			expect(studio.keyWindows).toEqual([sendWindowId])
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

const retryOf = (status: CommandStatus) =>
	Option.match(status.error, { onNone: () => "", onSome: (error) => error.retry })

const detailOf = (status: CommandStatus, key: string) =>
	Option.match(status.error, { onNone: () => undefined, onSome: (error) => error.detail?.[key] })

// Studio on ceres: the print and slice buttons are drawn, and the plate shows what the plater steps say after the load.
const linuxStudio = (overrides: Partial<FakeStudio> = {}) =>
	makeFakeStudio({
		linux: true,
		printButtonDrawn: true,
		plater: [{ shows: "sliced" }],
		...overrides,
	})

const at = (windowId: number, line: TextLine) => ({ windowId, ...clickPoint(line) })

const lineOf = (lines: ReadonlyArray<TextLine>, text: string) =>
	Option.getOrThrow(Option.fromNullishOr(lines.find((line) => line.text === text)))

const sliceClick = at(mainWindowId, platerSliceLine)
const printClick = at(mainWindowId, platerPrintLine)
const groupingOk = at(dialogWindowId, lineOf(filamentGroupingShot.lines, "OK"))
const groupingCancel = at(dialogWindowId, lineOf(filamentGroupingShot.lines, "Cancel"))
const grouping = Option.some({ title: "Filament grouping", shot: filamentGroupingShot })

const clicksOn = (studio: FakeStudio, click: { windowId: number; x: number; y: number }) =>
	studio.clicks.filter(
		(each) => each.windowId === click.windowId && each.x === click.x && each.y === click.y,
	).length

describe("print-prepare on Linux, where Studio may open the plate unsliced", () => {
	it.live("waits through Studio's Loading window and presses nothing in it", () => {
		const studio = linuxStudio({ loadingPolls: 3 })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.loadingShown).toBe(3)
			expect(studio.clicks.filter((click) => click.windowId === loadingWindowId)).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"answers Customized Preset with OK after Loading, and leaves Don't show again alone",
		() => {
			const studio = linuxStudio({
				loadingPolls: 2,
				loadDialog: Option.some({ title: "Customized Preset", shot: customizedPresetShot }),
			})

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(studio.clicks.filter((click) => click.windowId === dialogWindowId)).toEqual([
					at(dialogWindowId, lineOf(customizedPresetShot.lines, "OK")),
				])
				expect(studio.clicks.filter((click) => click.windowId === loadingWindowId)).toEqual([])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("waits out the printer sync toast and presses nothing while it shows", () => {
		const studio = linuxStudio({ toastPolls: 2 })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.toastShown).toBe(2)
			expect(studio.clicks.filter((click) => click.windowId === toastWindowId)).toEqual([])
			expect(studio.clicksWhileToast).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("presses Print plate on a sliced plate and never Slice plate", () => {
		const studio = linuxStudio()

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(Option.isSome(status.mapping)).toBe(true)
			expect(studio.clicks).toEqual([printClick])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"presses Print plate on a sliced plate even when the slice button reads Slice all",
		() => {
			const studio = linuxStudio({ plater: [{ shows: "sliced-slice-all" }] })

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(studio.clicks).toEqual([printClick])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live(
		"slices an unsliced plate: Slice plate, OK in Filament grouping, then Print plate once it is green twice",
		() => {
			const studio = linuxStudio({
				plater: [{ shows: "idle" }],
				sliceOpens: grouping,
				sliceScript: [{ shows: "slicing", reads: 3 }, { shows: "sliced" }],
			})

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(status.state).toBe("sent")
				expect(Option.isSome(status.mapping)).toBe(true)
				expect(studio.clicks).toEqual([sliceClick, groupingOk, printClick])
				expect(studio.platerReads.map((read) => read.shows).slice(-3)).toEqual([
					"slicing",
					"sliced",
					"sliced",
				])
				expect(Option.isSome(studio.sendDialog)).toBe(true)
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("slices without the grouping dialog when it does not open", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceScript: [{ shows: "slicing", reads: 2 }, { shows: "sliced" }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([sliceClick, printClick])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("refuses a slice button that reads Slice all before clicking anything", () => {
		const studio = linuxStudio({ plater: [{ shows: "idle-slice-all" }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("BadRequest")
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("refuses an unsliced plate 2, because Studio opened plate 1", () => {
		const studio = linuxStudio({ slicedPlates: [2], plater: [{ shows: "idle" }] })

		return Effect.gen(function* () {
			const status = yield* run({ ...prepare, plate: 2 })

			expect(messageOf(status)).toBe(
				"Studio opened plate 1 unsliced and the driver cannot pick plate 2",
			)
			expect(kindOf(status)).toBe("BadRequest")
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"fails as PrinterRefused when the plate stays ready to slice, with the canvas text",
		() => {
			const studio = linuxStudio({
				plater: [{ shows: "idle" }],
				sliceOpens: grouping,
				sliceScript: [{ shows: "idle" }],
			})

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(messageOf(status)).toBe("Studio could not slice plate 1")
				expect(kindOf(status)).toBe("PrinterRefused")
				expect(detailOf(status, "canvas")).toBe("Left nozzle only Object overlaps the plate edge")
				expect(clicksOn(studio, printClick)).toBe(0)
				expect(clicksOn(studio, sliceClick)).toBe(1)
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("starts the idle count again after a read that is not idle", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: grouping,
			sliceScript: [
				{ shows: "idle", forMs: 30 },
				{ shows: "slicing", reads: 1 },
				{ shows: "idle" },
			],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("PrinterRefused")

			const slicing = studio.platerReads.find((read) => read.shows === "slicing")
			const last = studio.platerReads.at(-1)

			expect(slicing).toBeDefined()
			// Without the restart the failure would come 50 ms after the first idle read, about 20 ms after the slicing read.
			expect((last?.at ?? 0) - (slicing?.at ?? 0)).toBeGreaterThanOrEqual(40)
			expect(clicksOn(studio, printClick)).toBe(0)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("cancels a Filament grouping dialog with no OK and fails as ControlMissing", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: Option.some({ title: "Filament grouping", shot: groupingNoOkShot }),
			sliceScript: [{ shows: "sliced" }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe("Studio's Filament grouping dialog shows no OK")
			expect(kindOf(status)).toBe("ControlMissing")
			expect(detailOf(status, "dialog")).toBe(dialogText(groupingNoOkShot.lines))
			expect(studio.clicks).toEqual([sliceClick, groupingCancel])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("presses nothing in a Filament grouping dialog with neither OK nor Cancel", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: Option.some({ title: "Filament grouping", shot: groupingNoButtonsShot }),
			sliceScript: [{ shows: "sliced" }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe("Studio's Filament grouping dialog shows no OK")
			expect(kindOf(status)).toBe("ControlMissing")
			expect(studio.clicks).toEqual([sliceClick])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("presses nothing when Studio shows neither print nor slice button after the load", () => {
		const studio = linuxStudio({ plater: [{ shows: "idle", reads: 1 }, { shows: "unknown" }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe(
				"Studio shows neither Print plate nor Slice plate after loading the file",
			)
			expect(kindOf(status)).toBe("ControlMissing")
			expect(detailOf(status, "dialog")).toBeDefined()
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("presses nothing when the plate already shows as slicing after the load", () => {
		const studio = linuxStudio({ plater: [{ shows: "slicing" }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe("Studio shows plate 1 neither sliced nor ready to slice")
			expect(kindOf(status)).toBe("NotConfirmed")
			expect(retryOf(status)).toBe("safe")
			expect(detailOf(status, "dialog")).toMatch(/Slicing/u)
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("cancels another dialog that opens while slicing and fails as DialogOpen", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: Option.some({ title: "Bambu Studio", shot: slicingQuestionShot }),
			sliceScript: [{ shows: "slicing" }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("DialogOpen")
			expect(studio.clicks).toEqual([
				sliceClick,
				at(dialogWindowId, lineOf(slicingQuestionShot.lines, "Cancel")),
			])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("gives up after sliceWait and never presses Print plate", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: grouping,
			sliceScript: [{ shows: "slicing" }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toMatch(/^Studio did not finish slicing plate 1 within /u)
			expect(kindOf(status)).toBe("NotConfirmed")
			expect(retryOf(status)).toBe("safe")
			expect(clicksOn(studio, printClick)).toBe(0)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("closes a dialog that shows another printer with its close box, and sends no key", () => {
		const studio = linuxStudio({
			plater: [{ shows: "idle" }],
			sliceOpens: grouping,
			sliceScript: [{ shows: "slicing", reads: 1 }, { shows: "sliced" }],
			sendShot: sendOtherPrinterShot,
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("PrinterRefused")
			expect(studio.closeBoxes).toEqual([sendWindowId])
			expect(studio.keys).toEqual([])
			expect(studio.sendDialog).toEqual(Option.none())
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("on the Mac fails a greyed Print plate as before and slices nothing", () => {
		const studio = makeFakeStudio({
			loadedTree: prepareTabTree.replace(
				'"Print plate" actions=[AXPress]',
				'"Print plate" DISABLED actions=[AXPress]',
			),
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe("Studio shows Print plate greyed out")
			expect(kindOf(status)).toBe("PrinterRefused")
			expect(studio.presses).toEqual([])
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

// Studio on ceres on 2026-12-05: the Send dialog missing from the window list, black until raised, and deaf to Escape.
const blackSendStudio = (overrides: Partial<FakeStudio> = {}) =>
	linuxStudio({ sendListed: false, escapeClosesSend: false, ...overrides })

const sendWindowJson = JSON.stringify({
	window_id: sendWindowId,
	mapped: true,
	hidden: false,
	listed: false,
})

describe("the Send print job dialog on Linux, found by name, woken and closed with its close box", () => {
	it.live("finds the unlisted black dialog by name, raises it once and reads the mapping", () => {
		const studio = blackSendStudio({ sendFlatUntilReveals: 1 })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(Option.isSome(status.mapping)).toBe(true)
			expect(studio.reveals).toEqual([sendWindowId])
			expect(studio.keys).toEqual([])
			expect(studio.clicks).toEqual([printClick])
			expect(studio.closeBoxes).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("raises a dialog that stays black at most once per settle until it paints", () => {
		const studio = blackSendStudio({
			sendFlatUntilReveals: 3,
			timing: { settle: Duration.millis(20), loadWait: Duration.seconds(1) },
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.reveals).toEqual([sendWindowId, sendWindowId, sendWindowId])

			const gaps = studio.revealTimes
				.slice(1)
				.map((at, index) => at - (studio.revealTimes[index] ?? 0))

			expect(gaps.every((gap) => gap >= 20)).toBe(true)
			expect(studio.keys).toEqual([])
			expect(studio.clicks).toEqual([printClick])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("closes a dialog that never paints with its close box and fails as NotConfirmed", () => {
		const studio = blackSendStudio({
			sendFlatUntilReveals: Number.POSITIVE_INFINITY,
			timing: { settle: Duration.millis(10), loadWait: Duration.seconds(1) },
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe(
				"Studio's Send print job dialog stayed blank for 0.1 seconds after the driver raised it",
			)
			expect(kindOf(status)).toBe("NotConfirmed")
			expect(retryOf(status)).toBe("safe")
			expect(detailOf(status, "sendWindow")).toBe(sendWindowJson)
			expect(studio.closeBoxes).toEqual([sendWindowId])
			expect(studio.keys).toEqual([])
			expect(studio.clicks).toEqual([printClick])
			expect(studio.sendDialog).toEqual(Option.none())
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails a black dialog the same way when loadWait ends before paintWait", () => {
		const studio = blackSendStudio({ sendFlatUntilReveals: Number.POSITIVE_INFINITY })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toMatch(
				/^Studio's Send print job dialog stayed blank for [\d.]+ seconds after the driver raised it$/u,
			)
			expect(detailOf(status, "sendWindow")).toBe(sendWindowJson)
			expect(studio.closeBoxes).toEqual([sendWindowId])
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"never raises Studio's unmapped Send window, and lists the windows when none opens",
		() => {
			const studio = blackSendStudio({ sendHiddenStale: true, sendOpens: false })

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(messageOf(status)).toBe(
					"Studio did not open the Send print job dialog after Print plate",
				)
				expect(kindOf(status)).toBe("NotConfirmed")
				expect(detailOf(status, "windows")).toMatch(new RegExp(`#${mainWindowId} on`, "u"))
				expect(detailOf(status, "windows")).not.toMatch(/Send print job/u)
				expect(studio.reveals).toEqual([])
				expect(studio.closeBoxes).toEqual([])
				expect(studio.keys).toEqual([])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)

	it.live("takes the mapped dialog over a larger unmapped one", () => {
		const studio = blackSendStudio({ sendHiddenStale: true, sendFlatUntilReveals: 1 })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.reveals).toEqual([sendWindowId])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("refuses to start while an unlisted Send dialog is open", () => {
		const studio = blackSendStudio()

		return Effect.gen(function* () {
			yield* run(prepare)

			const second = yield* run(prepare)

			expect(messageOf(second)).toBe("Studio already shows the Send print job dialog")
			expect(studio.opened).toEqual([downloadedPath])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("print-send finds the unlisted dialog by name and presses Send", () => {
		const studio = blackSendStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-send", prepareId })

			expect(status.state).toBe("sent")
			expect(studio.clicks).toContainEqual(sendClick)
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("print-send raises a prepared dialog that went black before it reads it", () => {
		const studio = blackSendStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))

			studio.sendFlatUntilReveals = 1

			const status = yield* run({ kind: "print-send", prepareId })

			expect(status.state).toBe("sent")
			expect(studio.reveals).toEqual([sendWindowId])
			expect(studio.clicks).toContainEqual(sendClick)
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("print-send reads Studio's failure from the unlisted dialog", () => {
		const studio = blackSendStudio({ onSend: "fails" })

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-send", prepareId })

			expect(messageOf(status)).toBe(
				"Studio answered: Failed to send the print job. Please try again.",
			)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("print-cancel closes the dialog with its close box and sends no key", () => {
		const studio = blackSendStudio()

		return Effect.gen(function* () {
			const prepareId = prepareIdOf(yield* run(prepare))
			const status = yield* run({ kind: "print-cancel", prepareId })

			expect(status.state).toBe("sent")
			expect(studio.closeBoxes).toEqual([sendWindowId])
			expect(studio.keys).toEqual([])
			expect(studio.clicks).not.toContainEqual(sendClick)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("on the Mac never looks up, raises or close-boxes the dialog", () => {
		const studio = makeFakeStudio()

		return Effect.gen(function* () {
			const first = prepareIdOf(yield* run(prepare))

			yield* run({ kind: "print-cancel", prepareId: first })

			const second = prepareIdOf(yield* run(prepare))

			yield* run({ kind: "print-send", prepareId: second })

			expect(studio.keys).toEqual(["escape"])
			expect(studio.namedLookups).toEqual([])
			expect(studio.reveals).toEqual([])
			expect(studio.closeBoxes).toEqual([])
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

describe("the self-check's unsaved project prompt", () => {
	const unsavedPromptOf = (studioConfig: Option.Option<string>) =>
		checkStudio.pipe(
			Effect.provide(fakeStudioLayer(makeFakeStudio({ studioConfig }))),
			Effect.map((health) => health.unsavedPrompt),
		)

	it.live("reports asks when Studio's config remembers no answer", () =>
		Effect.gen(function* () {
			expect(yield* unsavedPromptOf(Option.some('{"app": {"save_project_choise": ""}}'))).toBe(
				"asks",
			)
			expect(yield* unsavedPromptOf(Option.some('{"app": {}}'))).toBe("asks")
		}),
	)

	it.live("reports remembered when Studio's config holds an answer", () =>
		Effect.gen(function* () {
			expect(yield* unsavedPromptOf(Option.some('{"app": {"save_project_choise": "no"}}'))).toBe(
				"remembered",
			)
		}),
	)

	it.live("reports unknown when the config cannot be read", () =>
		Effect.gen(function* () {
			expect(yield* unsavedPromptOf(Option.none())).toBe("unknown")
		}),
	)
})

// The project the driver opened itself, which the open window shows, so the unsaved prompt gets No.
const ownedRecord = {
	project: "holder",
	path: `${dirname(downloadedPath)}/holder.gcode.3mf`,
	openedAt: "2026-12-06T05:29:00.000Z",
}
const firstDialogId = 33000
const secondDialogId = 33001

const savePrompt: FakeDialog = {
	title: "Bambu Studio - Save",
	shot: unsavedPromptShot,
	black: unsavedPromptBlackShot,
	appearsAfter: "load",
	closesOn: /^No$/u,
}
const taskCanceled: FakeDialog = {
	title: "Error",
	shot: taskCanceledShot,
	appearsAfter: "start",
}

const revealsOf = (studio: FakeStudio, id: number) =>
	studio.reveals.filter((each) => each === id).length

// The shot of a dialog with its own bytes, because the fake reader finds a shot's lines by its PNG.
const withLines = (shot: FakeDialog["shot"], lines: FakeDialog["shot"]["lines"]) => ({
	...shot,
	png: new Uint8Array(shot.png),
	lines,
})

describe("the unsaved project prompt on Linux", () => {
	it.live("raises a black prompt until it paints, then answers No and carries on", () => {
		const studio = linuxStudio({
			recorded: [ownedRecord],
			dialogs: [{ ...savePrompt, flatUntilReveals: 2 }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(revealsOf(studio, firstDialogId)).toBeGreaterThanOrEqual(2)
			expect(studio.clicks.filter((click) => click.windowId === firstDialogId)).toEqual([
				at(firstDialogId, lineOf(unsavedPromptShot.lines, "No")),
			])
			expect(studio.shown).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("fails as NotConfirmed and clicks nothing when the prompt never paints", () => {
		const studio = linuxStudio({
			recorded: [ownedRecord],
			dialogs: [{ ...savePrompt, flatUntilReveals: Number.POSITIVE_INFINITY }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("NotConfirmed")
			expect(retryOf(status)).toBe("safe")
			expect(messageOf(status)).toBe(
				"Studio's Bambu Studio - Save dialog stayed blank for 0.1 seconds after the driver raised it",
			)
			expect(JSON.parse(detailOf(status, "dialog") ?? "{}")).toEqual({
				title: "Bambu Studio - Save",
				window_id: firstDialogId,
			})
			expect(studio.clicks).toEqual([])
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("says Cancel was not found when the painted prompt shows neither No nor Cancel", () => {
		const bare = withLines(
			unsavedPromptShot,
			unsavedPromptShot.lines.filter((line) => line.text !== "No" && line.text !== "Cancel"),
		)
		const studio = linuxStudio({
			recorded: [ownedRecord],
			dialogs: [{ ...savePrompt, shot: bare }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("DialogOpen")
			expect(messageOf(status)).toBe(
				"Studio's unsaved project prompt shows no No button, and the driver could not find Cancel either",
			)
			expect(studio.clicks).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("says it cancelled when it clicked Cancel", () => {
		const noNo = withLines(
			unsavedPromptShot,
			unsavedPromptShot.lines.filter((line) => line.text !== "No"),
		)
		const studio = linuxStudio({
			recorded: [ownedRecord],
			dialogs: [{ ...savePrompt, shot: noNo }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe(
				"Studio's unsaved project prompt shows no No button, so the driver cancelled it",
			)
			expect(studio.clicks).toEqual([at(firstDialogId, lineOf(unsavedPromptShot.lines, "Cancel"))])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("closes a task was canceled Error that sits on the prompt, then answers No", () => {
		const studio = linuxStudio({
			recorded: [ownedRecord],
			dialogs: [
				{ ...taskCanceled, appearsAfter: "load" },
				{ ...savePrompt, flatUntilReveals: 1 },
			],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.keyWindows).toEqual([firstDialogId])
			expect(studio.clicks.filter((click) => click.windowId >= firstDialogId)).toEqual([
				at(secondDialogId, lineOf(unsavedPromptShot.lines, "No")),
			])
			expect(studio.shown).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("the harmless dialogs before print-prepare", () => {
	it.live("closes a task was canceled Error with Escape and goes on", () => {
		const studio = linuxStudio({ dialogs: [taskCanceled] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.keys).toEqual(["escape"])
			expect(studio.keyWindows).toEqual([firstDialogId])
			expect(studio.closeBoxes).toEqual([])
			expect(studio.shown).toEqual([])
			expect(studio.opened).toEqual([downloadedPath])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("names the dialog it closed in the detail of a later failure", () => {
		const studio = linuxStudio({ dialogs: [taskCanceled], sendOpens: false })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("NotConfirmed")
			expect(detailOf(status, "dismissed")).toBe(`Error: ${dialogText(taskCanceledShot.lines)}`)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("uses the close box when the Error ignores Escape", () => {
		const studio = linuxStudio({ dialogs: [{ ...taskCanceled, escapeCloses: false }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.keys).toEqual(["escape"])
			expect(studio.closeBoxes).toEqual([firstDialogId])
			expect(studio.shown).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("leaves an Error with other text open and refuses as DialogOpen", () => {
		const other = withLines(taskCanceledShot, [
			{ text: "The printer is offline.", x: 20, y: 30, width: 200, height: 20 },
		])
		const studio = linuxStudio({ dialogs: [{ ...taskCanceled, shot: other }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("DialogOpen")
			expect(messageOf(status)).toBe("Studio already shows a dialog: Error")
			expect(detailOf(status, "dialog")).toBe("Error The printer is offline.")
			expect(studio.keys).toEqual([])
			expect(studio.clicks).toEqual([])
			expect(studio.closeBoxes).toEqual([])
			expect(studio.shown).toHaveLength(1)
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("does not close a task was canceled text under another title", () => {
		const studio = linuxStudio({ dialogs: [{ ...taskCanceled, title: "Warning" }] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(messageOf(status)).toBe("Studio already shows a dialog: Warning")
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("raises a black Error before judging it, and fails when it never paints", () => {
		const studio = linuxStudio({
			dialogs: [{ ...taskCanceled, flatUntilReveals: Number.POSITIVE_INFINITY }],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("NotConfirmed")
			expect(messageOf(status)).toMatch(/^Studio's Error dialog stayed blank for/u)
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live(
		"changes nothing on the Mac, where an Error ignores a flat check and uses no close box",
		() => {
			const studio = makeFakeStudio({ dialogs: [{ ...taskCanceled, escapeCloses: false }] })

			return Effect.gen(function* () {
				const status = yield* run(prepare)

				expect(kindOf(status)).toBe("DialogOpen")
				expect(studio.keys).toEqual(["escape"])
				expect(studio.reveals).toEqual([])
				expect(studio.closeBoxes).toEqual([])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)
})

const loadFailed: FakeDialog = {
	title: "Bambu Studio error",
	shot: loadFailedShot,
	appearsAfter: "load",
	closesOn: /^OK$/u,
}
const noGeometry: FakeDialog = {
	title: "Warning",
	shot: noGeometryShot,
	appearsAfter: "load",
	closesOn: /^Yes$/u,
}

describe("a print file Studio cannot load", () => {
	it.live("acknowledges both dialogs and fails as BadRequest, leaving no dialog open", () => {
		const studio = linuxStudio({ dialogs: [loadFailed, noGeometry] })

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(kindOf(status)).toBe("BadRequest")
			expect(messageOf(status)).toBe("Studio could not load the print file")
			expect(detailOf(status, "dialog")).toBe(
				"Bambu Studio error Loading of a model file failed. OK",
			)
			expect(studio.shown).toEqual([])
			expect(studio.keys).toEqual([])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})

	it.live("closes the dialogs a failed load left behind before the next print, and goes on", () => {
		const studio = linuxStudio({
			dialogs: [
				{ ...loadFailed, appearsAfter: "start" },
				{ ...noGeometry, appearsAfter: "start" },
			],
		})

		return Effect.gen(function* () {
			const status = yield* run(prepare)

			expect(status.state).toBe("sent")
			expect(studio.shown).toEqual([])
			expect(studio.keys).toEqual([])
			expect(studio.opened).toEqual([downloadedPath])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})
