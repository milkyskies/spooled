import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit, Option } from "effect"
import type { Command } from "../../domain/models/command"
import {
	cameraPlayingShot,
	cameraStoppedShot,
	dialogWindowId,
	type FakeStudio,
	fakeStudioLayer,
	lightDialogShot,
	mainWindowId,
	makeFakeStudio,
	prepareTabTree,
	type Shot,
} from "../../test-support/fake-studio"
import { checkStudio } from "./check-studio"
import { getCommand, submitCommand } from "./submit-command"

const pause: Command = { kind: "pause" }
const stop: Command = { kind: "stop" }

// A confirmation Studio might show for Stop. Only its text matters to the fake reader.
const stopConfirmation: Shot = {
	png: new Uint8Array(1),
	width: 800,
	height: 200,
	lines: [
		{ text: "Are you sure you want to stop this print?", x: 100, y: 50, width: 500, height: 30 },
		{ text: "OK", x: 500, y: 150, width: 60, height: 30 },
		{ text: "Cancel", x: 650, y: 150, width: 100, height: 30 },
	],
}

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

describe("a pause command", () => {
	it.live("presses Pause and reports sent when Studio asks nothing", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio()
			const status = yield* run(studio, pause)

			expect(status).toEqual({ state: "sent", reason: Option.none() })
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

	it.live("opens the Device tab first, then stops the camera it starts", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ tree: prepareTabTree, mainShot: cameraPlayingShot })
			const status = yield* run(studio, pause)

			expect(status.state).toBe("sent")
			expect(studio.presses).toEqual([1])
			expect(studio.clicks).toEqual([
				{ windowId: mainWindowId, x: 669, y: 86 },
				{ windowId: mainWindowId, x: 420, y: 842 },
			])
			expect(studio.mainShot).toBe(cameraStoppedShot)
		}),
	)
})

describe("Studio's confirmation dialogs", () => {
	it.live("answers a Stop confirmation with OK beside Cancel", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ dialogOnPress: new Map([[2, stopConfirmation]]) })
			const status = yield* run(studio, stop)

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 530, y: 165 }])
		}),
	)

	it.live("refuses a dialog with no button for the command and closes it with its way out", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ dialogOnPress: new Map([[2, lightDialogShot]]) })
			const status = yield* run(studio, stop)

			expect(Option.getOrElse(status.reason, () => "")).toMatch(
				/^Studio answered: Turning the lights off during a task/u,
			)
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 1167, y: 276 }])
		}),
	)

	it.live("fails when the dialog does not close after the answer", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				dialogOnPress: new Map([[2, stopConfirmation]]),
				dialogCloses: false,
			})
			const status = yield* run(studio, stop)

			expect(status).toEqual({
				state: "failed",
				reason: Option.some("Studio's confirmation stayed open after the driver answered it"),
			})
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

	it.live(
		"refuses a second command while the first runs, and any command while a dialog stays open",
		() => {
			const studio = makeFakeStudio({
				dialogOnPress: new Map([[2, stopConfirmation]]),
				dialogCloses: false,
			})

			return Effect.gen(function* () {
				const first = yield* submitCommand(stop)
				const second = yield* submitCommand(pause).pipe(Effect.flip)

				expect(second._tag).toBe("CommandBusy")
				expect((yield* settled(first.id)).state).toBe("failed")

				const blocked = yield* submitCommand(pause)

				expect(Option.getOrElse((yield* settled(blocked.id)).reason, () => "")).toBe(
					"Studio already shows a dialog: Are you sure you want to stop this print? OK Cancel",
				)

				studio.dialog = Option.none()

				const third = yield* submitCommand(pause)

				expect((yield* settled(third.id)).state).toBe("sent")
				expect(studio.presses).toEqual([2, 1])
			}).pipe(Effect.provide(fakeStudioLayer(studio)))
		},
	)
})

describe("the self-check", () => {
	it.live("finds every control without pressing, reads the printer and stops the camera", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ mainShot: cameraPlayingShot })
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health).toEqual({
				studio: "running",
				signedIn: true,
				printer: Option.some("talos"),
				controls: { pause: "found", resume: "found", stop: "found" },
				camera: "stopped",
			})
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("reports Studio missing", () =>
		Effect.gen(function* () {
			const health = yield* checkStudio.pipe(
				Effect.provide(fakeStudioLayer(makeFakeStudio({ running: false }))),
			)

			expect(health.studio).toBe("missing")
			expect(health.camera).toBe("unknown")
		}),
	)
})
