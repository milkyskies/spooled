import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit, Option } from "effect"
import { parseAxTree } from "../../domain/models/ax-element"
import type { Command } from "../../domain/models/command"
import {
	devicePageShot,
	dialogWindowId,
	type FakeStudio,
	fakeStudioLayer,
	lightDialogShot,
	mainWindowId,
	makeFakeStudio,
	prepareTabTree,
} from "../../test-support/fake-studio"
import { checkStudio } from "./check-studio"
import { getCommand, submitCommand } from "./submit-command"

const lightOff: Command = { kind: "light", on: Option.some(false) }
const pause: Command = { kind: "pause", on: Option.none() }

// Waits for the background press to settle, giving up after a bounded number of polls.
const settled = (id: string) =>
	Effect.gen(function* () {
		for (let poll = 0; poll < 500; poll++) {
			const status = yield* getCommand(id)

			if (status.state !== "running") return status

			yield* Effect.sleep("1 millis")
		}

		return yield* Effect.die(`command ${id} was still running after 500 polls`)
	})

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

describe("a light command", () => {
	it.live("answers Studio's warning during a print by turning the light off", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ dialogOnPress: new Map([[26, lightDialogShot]]) })
			const status = yield* run(studio, lightOff)

			expect(status).toEqual({ state: "sent", reason: Option.none() })
			expect(studio.presses).toEqual([26])
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 1382, y: 275 }])
		}),
	)

	it.live("presses nothing when the bulb already shows the wanted state", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, { kind: "light", on: Option.some(true) })

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("fails with Studio's words when its dialog does not close", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				dialogOnPress: new Map([[26, lightDialogShot]]),
				dialogCloses: false,
			})
			const status = yield* run(studio, lightOff)

			expect(status).toEqual({
				state: "failed",
				reason: Option.some("Studio's confirmation stayed open after the driver answered it"),
			})
		}),
	)
})

describe("a pause command", () => {
	it.live("presses Pause and reports sent when Studio asks nothing", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, pause)

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([1])
		}),
	)

	it.live("fails without pressing when Studio shows Resume", () =>
		Effect.gen(function* () {
			const pausedTree = makeFakeStudio().tree.replace('help="Pause"', 'help="Resume"')
			const studio = makeFakeStudio({ tree: pausedTree, deviceTree: pausedTree })
			const status = yield* run(studio, pause)

			expect(status).toEqual({
				state: "failed",
				reason: Option.some("Studio shows Resume, so the print is already paused"),
			})
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("opens the Device tab first when Studio shows another tab", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ tree: prepareTabTree, mainShot: devicePageShot })
			const status = yield* run(studio, pause)

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: mainWindowId, x: 401, y: 52 }])
			expect(studio.presses).toEqual([1])
		}),
	)
})

describe("refusals", () => {
	it.live("refuses with 503 when Studio is not running", () =>
		Effect.gen(function* () {
			const exit = yield* submitCommand(pause).pipe(
				Effect.provide(fakeStudioLayer(makeFakeStudio({ running: false }))),
				Effect.exit,
			)

			expect(
				Exit.isFailure(exit) && JSON.stringify(exit.cause).includes("Bambu Studio is not running"),
			).toBe(true)
		}),
	)

	it.live("refuses a second command while the first runs", () => {
		const studio = makeFakeStudio({
			dialogOnPress: new Map([[26, lightDialogShot]]),
			dialogCloses: false,
		})

		return Effect.gen(function* () {
			const first = yield* submitCommand(lightOff)
			const second = yield* submitCommand(pause).pipe(Effect.flip)

			expect(second._tag).toBe("CommandBusy")

			expect((yield* settled(first.id)).state).toBe("failed")

			const blocked = yield* submitCommand(pause)

			expect(Option.getOrElse((yield* settled(blocked.id)).reason, () => "")).toMatch(
				/^Studio already shows a dialog: Turning the lights off during a task/u,
			)

			studio.dialog = Option.none()

			const third = yield* submitCommand(pause)

			expect((yield* settled(third.id)).state).toBe("sent")
			expect(studio.presses).toEqual([26, 1])
		}).pipe(Effect.provide(fakeStudioLayer(studio)))
	})
})

describe("the self-check", () => {
	it.live("finds every control and the printer on the Device page", () =>
		Effect.gen(function* () {
			const health = yield* checkStudio.pipe(
				Effect.provide(fakeStudioLayer(makeFakeStudio({ mainShot: devicePageShot }))),
			)

			expect(health).toEqual({
				studio: "running",
				signedIn: true,
				printer: Option.some("talos"),
				controls: { pause: "found", resume: "found", stop: "found", lamp: "found" },
			})
		}),
	)

	it.live("reports Studio missing", () =>
		Effect.gen(function* () {
			const health = yield* checkStudio.pipe(
				Effect.provide(fakeStudioLayer(makeFakeStudio({ running: false }))),
			)

			expect(health.studio).toBe("missing")
			expect(parseAxTree("").length).toBe(0)
		}),
	)
})
