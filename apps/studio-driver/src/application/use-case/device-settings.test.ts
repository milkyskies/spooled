import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { parseAxTree } from "../../domain/models/ax-element"
import type { Command } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import {
	deviceIndex,
	devicePartialLines,
	devicePartialShot,
	devicePartialTree,
	devicePrintingTree,
	dialogWindowId,
	type FakeStudio,
	fakeStudioLayer,
	mainWindowId,
	makeFakeStudio,
	type Shot,
	speedWindowId,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { findControls } from "./check-studio"
import { findHeaterRows, findSpeedButton, findTemperatureFields } from "./device-settings"
import { submitCommand } from "./submit-command"

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const failureOf = (status: { readonly error: Option.Option<Failure> }) =>
	Option.getOrUndefined(status.error)

const partialStudio = () =>
	makeFakeStudio({
		tree: devicePartialTree,
		deviceTree: devicePartialTree,
		mainShot: devicePartialShot,
	})

describe("the Device page Studio really showed on 2026-12-04", () => {
	const elements = parseAxTree(devicePartialTree)

	it("lists only the nozzle fields and no speed button in its tree", () => {
		expect([...findTemperatureFields(elements).keys()]).toEqual(["left-nozzle", "right-nozzle"])
		expect(findSpeedButton(elements)).toEqual(Option.none())
	})

	it("shows the four heaters' targets in its screenshot, top to bottom", () => {
		expect(
			Object.fromEntries(
				[...findHeaterRows(devicePartialLines)].map(([heater, row]) => [heater, row.target]),
			),
		).toEqual({ "left-nozzle": 245, "right-nozzle": 25, bed: 70, chamber: 0 })
	})

	it("counts the speed and the temperatures as found", () => {
		const controls = findControls(elements, true, true, devicePartialLines)

		expect(controls.speed).toBe("found")
		expect(controls.temperatures).toBe("found")
	})

	it.live("sets the bed by clicking its target in the screenshot", () =>
		Effect.gen(function* () {
			const studio = partialStudio()
			const status = yield* run(studio, { kind: "temperature", heater: "bed", targetC: 55 })
			const bed = findHeaterRows(devicePartialLines).get("bed")

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: mainWindowId, ...bed?.targetAt }])
			expect(studio.rowsSent).toEqual(["|55"])
			expect(studio.keys).toEqual(["cmd+a", "delete", "return"])
		}),
	)

	it.live("puts the chamber's earlier target back when the screenshot shows other digits", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				tree: devicePartialTree,
				deviceTree: devicePartialTree,
				mainShot: devicePartialShot,
				typingDoubles: true,
			})
			const status = yield* run(studio, { kind: "temperature", heater: "chamber", targetC: 21 })

			expect(failureOf(status)).toMatchObject({
				kind: "NotConfirmed",
				message: "Studio's chamber field showed 212 instead of 21, so nothing was sent",
			})
			expect(studio.rowsSent).toEqual(["31 /00"])
		}),
	)

	it.live("opens the speed levels by clicking the percent in the screenshot", () =>
		Effect.gen(function* () {
			const studio = partialStudio()
			const status = yield* run(studio, { kind: "speed", level: "sport" })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([])
			expect(studio.speedsSent).toEqual([2])
			expect(studio.speedPopup).toBe(false)
		}),
	)
})

describe("the temperature fields", () => {
	it("tells the nozzles by their L and R, and the bed and chamber by their order", () => {
		const fields = findTemperatureFields(parseAxTree(devicePrintingTree))

		expect(
			Object.fromEntries(
				[...fields].map(([heater, field]) => [heater, Option.getOrUndefined(field.index)]),
			),
		).toEqual({
			"left-nozzle": deviceIndex.leftNozzle,
			"right-nozzle": deviceIndex.rightNozzle,
			bed: deviceIndex.bed,
			chamber: deviceIndex.chamber,
		})
	})

	it.live("replaces the field's number and presses Enter", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, { kind: "temperature", heater: "bed", targetC: 55 })

			expect(status.state).toBe("sent")
			expect(studio.temperaturesSent).toEqual([{ index: deviceIndex.bed, value: "55" }])
			expect(studio.keys).toEqual(["cmd+a", "delete", "return"])
		}),
	)

	it.live("puts the earlier target back when the field shows other digits than typed", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ typingDoubles: true })
			const status = yield* run(studio, {
				kind: "temperature",
				heater: "right-nozzle",
				targetC: 21,
			})

			expect(failureOf(status)).toMatchObject({
				kind: "NotConfirmed",
				message: "Studio's right nozzle field showed 212 instead of 21, so nothing was sent",
			})
			expect(studio.temperaturesSent).toEqual([{ index: deviceIndex.rightNozzle, value: "252" }])
		}),
	)

	it.live("fails with the warning Studio's page shows for a target over its limit", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				fieldWarning: Option.some("The maximum temperature cannot exceed 65"),
			})
			const status = yield* run(studio, { kind: "temperature", heater: "chamber", targetC: 70 })

			expect(failureOf(status)).toMatchObject({
				kind: "PrinterRefused",
				message: "Studio answered: The maximum temperature cannot exceed 65",
			})
		}),
	)

	it.live("cancels a dialog Studio opens after Enter and fails with its words", () =>
		Effect.gen(function* () {
			const switchToHeating: Shot = {
				png: new Uint8Array([9]),
				width: 800,
				height: 200,
				lines: [
					{
						text: "If the chamber temperature exceeds 40℃, the system will automatically switch to heating mode. Please confirm whether to switch.",
						x: 40,
						y: 40,
						width: 700,
						height: 30,
					},
					{ text: "OK", x: 500, y: 150, width: 60, height: 30 },
					{ text: "Cancel", x: 650, y: 150, width: 100, height: 30 },
				],
			}
			const studio = makeFakeStudio({ enterDialog: Option.some(switchToHeating) })
			const status = yield* run(studio, { kind: "temperature", heater: "chamber", targetC: 45 })

			expect(failureOf(status)).toMatchObject({ kind: "PrinterRefused" })
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 700, y: 165 }])
		}),
	)
})

describe("the speed", () => {
	it.live("clicks the bar once per level towards the asked one, then closes the popup", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, { kind: "speed", level: "ludicrous" })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([deviceIndex.speed])
			expect(studio.speedsSent).toEqual([2, 3])
			expect(studio.clicks.every((click) => click.windowId === speedWindowId)).toBe(true)
			expect(studio.speedPopup).toBe(false)
		}),
	)

	it.live("moves down as well", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, { kind: "speed", level: "silent" })

			expect(status.state).toBe("sent")
			expect(studio.speedsSent).toEqual([0])
		}),
	)

	it.live("fails when the speed button shows a percent of no level", () =>
		Effect.gen(function* () {
			const tree = devicePrintingTree.replaceAll('"100%"', '"112%"')
			const studio = makeFakeStudio({ tree, deviceTree: tree })
			const status = yield* run(studio, { kind: "speed", level: "sport" })

			expect(failureOf(status)).toMatchObject({ kind: "BadRequest" })
			expect(studio.presses).toEqual([])
		}),
	)
})
