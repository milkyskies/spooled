import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit, Option } from "effect"
import type { Command } from "../../domain/models/command"
import { permissionMissing } from "../../domain/models/failure"
import { clickPoint } from "../../domain/services/screen-text"
import {
	cameraPlayingShot,
	cameraStoppedShot,
	cancelPrintShot,
	dialogWindowId,
	type FakeDialog,
	type FakeStudio,
	fakeStudioLayer,
	lightDialogShot,
	mainWindowId,
	makeFakeStudio,
	noWindowsTree,
	prepareTabTree,
	type Shot,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { checkStudio } from "./check-studio"
import { submitCommand } from "./submit-command"

const noExtras = { mapping: Option.none(), prepareId: Option.none() }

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

			expect(status).toEqual({ ...noExtras, state: "sent", error: Option.none() })
			expect(studio.presses).toEqual([1])
		}),
	)

	it.live("fails without pressing when Studio shows Resume", () =>
		Effect.gen(function* () {
			const pausedTree = makeFakeStudio().tree.replace('help="Pause"', 'help="Resume"')
			const studio = makeFakeStudio({ tree: pausedTree, deviceTree: pausedTree })
			const status = yield* run(studio, pause)

			expect(status).toEqual({
				...noExtras,
				state: "failed",
				error: Option.some({
					kind: "BadRequest",
					message: "Studio shows Resume, so the print is already paused",
					retry: "after-fix",
					fix: "Read the printer's state before choosing the command",
					detail: { screenshot: "/evidence/pause/main.png", tree: "/evidence/pause/main.tree.md" },
				}),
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
				{ windowId: mainWindowId, x: 802, y: 104 },
				{ windowId: mainWindowId, x: 504, y: 1010 },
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

			expect(
				Option.match(status.error, { onNone: () => "", onSome: (error) => error.message }),
			).toMatch(/^Studio answered: Turning the lights off during a task/u)
			expect(studio.clicks).toEqual([{ windowId: dialogWindowId, x: 1294, y: 306 }])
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
				...noExtras,
				state: "failed",
				error: Option.some({
					kind: "NotConfirmed",
					message: "Studio's confirmation stayed open after the driver answered it",
					retry: "safe",
					fix: "Look at Studio's window to see what it did",
					detail: { screenshot: "/evidence/stop/main.png", tree: "/evidence/stop/main.tree.md" },
				}),
			})
		}),
	)
})

// Studio on Linux answers Stop with a window titled "Cancel print", whose Yes and No are drawn.
const cancelPrint: FakeDialog = {
	title: "Cancel print",
	shot: cancelPrintShot,
	appearsAfter: "stop",
	closesOn: /^Yes$/u,
	confirmsStop: true,
}
const yesLine = cancelPrintShot.lines.find((line) => line.text === "Yes")
const yesClick = yesLine === undefined ? undefined : clickPoint(yesLine)
const firstDialogId = 33000

const errorOf = (status: { readonly error: Option.Option<{ readonly message: string }> }) =>
	Option.match(status.error, { onNone: () => "", onSome: (error) => error.message })

describe("a stop command on Linux", () => {
	it.live("answers Cancel print with Yes and succeeds once Stop is greyed out", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ linux: true, dialogs: [cancelPrint] })
			const status = yield* run(studio, stop)

			expect(status.state).toBe("sent")
			expect(studio.clicks).toEqual([{ windowId: firstDialogId, ...yesClick }])
			expect(studio.shown).toEqual([])
			expect(studio.tree).toContain('help="Stop" DISABLED')
		}),
	)

	it.live("fails as NotConfirmed when Stop stays enabled after the Yes", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ linux: true, dialogs: [cancelPrint], stopTakes: false })
			const status = yield* run(studio, stop)

			expect(errorOf(status)).toBe(
				"Studio still shows the print running after the driver answered Yes to Cancel print",
			)
			expect(Option.map(status.error, (error) => [error.kind, error.retry])).toEqual(
				Option.some(["NotConfirmed", "safe"]),
			)
			expect(studio.clicks).toEqual([{ windowId: firstDialogId, ...yesClick }])
		}),
	)

	it.live(
		"refuses a second stop while the first Cancel print is still open, and presses nothing",
		() =>
			Effect.gen(function* () {
				const studio = makeFakeStudio({
					linux: true,
					dialogs: [{ ...cancelPrint, appearsAfter: "start" }],
				})
				const status = yield* run(studio, stop)

				expect(Option.map(status.error, (error) => [error.kind, error.message])).toEqual(
					Option.some(["DialogOpen", "Studio already shows a dialog: Cancel print"]),
				)
				expect(studio.presses).toEqual([])
				expect(studio.clicks).toEqual([])
				expect(studio.keys).toEqual([])
			}),
	)

	it.live("raises a black Cancel print and clicks Yes once it paints", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				linux: true,
				dialogs: [{ ...cancelPrint, flatUntilReveals: 1 }],
			})
			const status = yield* run(studio, stop)

			expect(status.state).toBe("sent")
			expect(studio.reveals.filter((id) => id === firstDialogId).length).toBeGreaterThanOrEqual(1)
			expect(studio.clicks).toEqual([{ windowId: firstDialogId, ...yesClick }])
		}),
	)

	it.live("fails without a click when Cancel print stays black", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({
				linux: true,
				dialogs: [{ ...cancelPrint, flatUntilReveals: Number.POSITIVE_INFINITY }],
			})
			const status = yield* run(studio, stop)

			expect(errorOf(status)).toMatch(/^Studio's Cancel print dialog stayed blank for/u)
			expect(studio.clicks).toEqual([])
		}),
	)
})

describe("a stop command on the Mac", () => {
	it.live(
		"reads the confirmation once and never raises or closes a window with the close box",
		() =>
			Effect.gen(function* () {
				const studio = makeFakeStudio({ dialogOnPress: new Map([[2, stopConfirmation]]) })
				const status = yield* run(studio, stop)

				expect(status.state).toBe("sent")
				expect(studio.reveals).toEqual([])
				expect(studio.closeBoxes).toEqual([])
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

				expect((yield* settled(blocked.id)).error).toEqual(
					Option.some({
						kind: "DialogOpen",
						message: "Studio already shows a dialog",
						retry: "after-fix",
						fix: "Answer or close the dialog in Studio, then send the command again",
						detail: {
							dialog: "Are you sure you want to stop this print? OK Cancel",
							screenshot: "/evidence/pause/main.png",
							tree: "/evidence/pause/main.tree.md",
						},
					}),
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
				controls: {
					pause: "found",
					resume: "found",
					stop: "found",
					print: "found",
					presets: "found",
					slots: "found",
					speed: "found",
					temperatures: "found",
					load: "found",
					unload: "found",
				},
				camera: "stopped",
				unsavedPrompt: "asks",
				failure: Option.none(),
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
			expect(health.failure).toEqual(Option.none())
		}),
	)

	it.live("reports a missing permission instead of a signed-out Studio", () =>
		Effect.gen(function* () {
			const denied = permissionMissing("macOS has not given CuaDriver Screen Recording", "Grant it")
			const studio = makeFakeStudio({ accessDenied: Option.some(denied) })
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health.studio).toBe("running")
			expect(health.signedIn).toBe(false)
			expect(health.failure).toEqual(
				Option.some({
					kind: "PermissionMissing",
					message: "macOS has not given CuaDriver Screen Recording",
					retry: "after-fix",
					fix: "Grant it",
				}),
			)
		}),
	)

	it.live("says the Mac's screen is locked before reading or clicking Studio", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ screenLocked: true })
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health.failure).toEqual(
				Option.some(
					expect.objectContaining({
						kind: "StudioMissing",
						message: expect.stringContaining("screen is locked"),
					}),
				),
			)
			expect(studio.clicks).toEqual([])
		}),
	)

	it.live("says Studio lost its windows instead of clicking a Device tab it cannot read", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ tree: noWindowsTree })
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health.failure).toEqual(
				Option.some(
					expect.objectContaining({
						kind: "StudioMissing",
						message: expect.stringContaining("lists none of its windows"),
					}),
				),
			)
			expect(studio.clicks).toEqual([])
		}),
	)

	it.live("reports why it could not open the Device tab", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ driverFails: Option.some("no windows") })
			const health = yield* checkStudio.pipe(Effect.provide(fakeStudioLayer(studio)))

			expect(health.signedIn).toBe(false)
			expect(health.failure).toEqual(
				Option.some(
					expect.objectContaining({
						kind: "DriverCrashed",
						detail: { cuaDriver: "no windows" },
					}),
				),
			)
		}),
	)
})
