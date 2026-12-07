import { describe, expect, it } from "@effect/vitest"
import { Effect, Option } from "effect"
import type { Command, SkipObjects } from "../../domain/models/command"
import {
	devicePrintingTree,
	deviceSkipTree,
	type FakeStudio,
	fakeStudioLayer,
	makeFakeStudio,
	otherWindowId,
	skipButtonIndex,
	skipConfirmWindowId,
	skipWindowId,
} from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { submitCommand } from "./submit-command"

const hooks = [
	{ id: 61, name: "hook.stl" },
	{ id: 75, name: "hook.stl" },
	{ id: 89, name: "hook.stl" },
	{ id: 103, name: "hook.stl" },
] as const

const skip = (objectIds: SkipObjects["objectIds"]): Command => ({
	kind: "skip-objects",
	objectIds,
	objects: hooks,
})

const printing = (overrides: Partial<FakeStudio> = {}) =>
	makeFakeStudio({ tree: deviceSkipTree, deviceTree: deviceSkipTree, ...overrides })

const run = (studio: FakeStudio, command: Command) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)

		return yield* settled(id)
	}).pipe(Effect.provide(fakeStudioLayer(studio)))

const reasonOf = (status: Effect.Success<ReturnType<typeof run>>) =>
	Option.map(status.error, ({ kind, message }) => ({ kind, message }))

const detailOf = (status: Effect.Success<ReturnType<typeof run>>) =>
	Option.getOrThrow(status.error).detail

const failureOf = (status: { readonly error: Option.Option<{ readonly kind: string }> }) =>
	Option.map(status.error, (error) => error.kind)

describe("a skip-objects command", () => {
	it.live(
		"ticks the asked copies by their place in id order, skips them and closes the dialog",
		() =>
			Effect.gen(function* () {
				const studio = printing()
				const status = yield* run(studio, skip([103, 75]))

				expect(status.state).toBe("sent")
				expect(studio.presses[0]).toBe(skipButtonIndex)
				expect(studio.skippedSent).toEqual([1, 3])
				expect(studio.skip).toEqual(Option.none())
			}),
	)

	it.live("refuses without pressing anything when Studio shows no Parts Skip button", () =>
		Effect.gen(function* () {
			const studio = makeFakeStudio({ tree: devicePrintingTree, deviceTree: devicePrintingTree })
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("PrinterRefused"))
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("refuses a greyed out Parts Skip button", () =>
		Effect.gen(function* () {
			const greyed = deviceSkipTree.replace('help="Parts Skip"', 'help="Parts Skip" DISABLED')
			const studio = printing({ tree: greyed, deviceTree: greyed })
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("PrinterRefused"))
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("closes the dialog when Studio lists other objects than spooled's copy", () =>
		Effect.gen(function* () {
			const studio = printing({
				skipRows: [
					{ name: "hook.stl", skipped: false },
					{ name: "clip.stl", skipped: false },
				],
			})
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("SelectionMismatch"))
			expect(studio.skippedSent).toEqual([])
			expect(studio.skip).toEqual(Option.none())
			expect(studio.keyWindows).toEqual([skipWindowId])
		}),
	)

	it.live("refuses an object the printer already skipped", () =>
		Effect.gen(function* () {
			const studio = printing({
				skipRows: hooks.map((hook, index) => ({ name: hook.name, skipped: index === 0 })),
			})
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("BadRequest"))
			expect(studio.skippedSent).toEqual([])
		}),
	)

	it.live("refuses an id that is not on the plate", () =>
		Effect.gen(function* () {
			const studio = printing()
			const status = yield* run(studio, skip([7]))

			expect(failureOf(status)).toEqual(Option.some("BadRequest"))
			expect(studio.skippedSent).toEqual([])
		}),
	)

	it.live("fails when Studio cannot load the plate's objects from the printer", () =>
		Effect.gen(function* () {
			const studio = printing({ skipLoads: "failed" })
			const status = yield* run(studio, skip([61]))

			expect(Option.map(status.error, ({ kind, retry }) => ({ kind, retry }))).toEqual(
				Option.some({ kind: "PrinterRefused", retry: "after-fix" }),
			)
			expect(studio.skip).toEqual(Option.none())
		}),
	)

	it.live("fails and closes the dialog when it never stops loading", () =>
		Effect.gen(function* () {
			const studio = printing({ skipLoads: "never" })
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("NotConfirmed"))
			expect(studio.skip).toEqual(Option.none())
			expect(studio.keyWindows).toEqual([skipWindowId])
		}),
	)

	it.live("presses no Skip when a tick box does not take", () =>
		Effect.gen(function* () {
			const studio = printing({ stuckSkipRows: new Set([2]) })
			const status = yield* run(studio, skip([61, 89]))

			expect(failureOf(status)).toEqual(Option.some("SelectionMismatch"))
			expect(studio.skippedSent).toEqual([])
			expect(studio.keyWindows).toEqual([skipWindowId])
		}),
	)

	it.live("never confirms a skip that Studio would turn into a stop", () =>
		Effect.gen(function* () {
			const studio = printing({
				skipRows: hooks.map((hook, index) => ({ name: hook.name, skipped: index > 0 })),
			})
			const status = yield* run(studio, { ...skip([61]) })

			expect(failureOf(status)).toEqual(Option.some("BadRequest"))
			expect(studio.skippedSent).toEqual([])
			expect(studio.skip).toEqual(Option.none())
			expect(studio.keyWindows).toEqual([skipConfirmWindowId, skipWindowId])
		}),
	)

	it.live("refuses while the Send print job dialog is open", () =>
		Effect.gen(function* () {
			const studio = printing({ sendDialog: Option.some(makeFakeStudio().sendShot) })
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("DialogOpen"))
			expect(studio.presses).toEqual([])
		}),
	)

	it.live("sends no key when Parts Skip opens no window", () =>
		Effect.gen(function* () {
			const studio = printing({ partsSkipOpens: "nothing" })
			const status = yield* run(studio, skip([61]))

			expect(reasonOf(status)).toEqual(
				Option.some({
					kind: "NotConfirmed",
					message:
						"Studio opened no window when the driver pressed Parts Skip. Studio greys Parts Skip until the print is past its preparation, and the Linux tree cannot show that",
				}),
			)
			expect(studio.keys).toEqual([])
		}),
	)

	it.live("saves evidence of another window Parts Skip opens, then closes it", () =>
		Effect.gen(function* () {
			const studio = printing({ partsSkipOpens: "other" })
			const status = yield* run(studio, skip([61]))

			expect(reasonOf(status)).toEqual(
				Option.some({
					kind: "DialogOpen",
					message:
						"Studio opened Print Options when the driver pressed Parts Skip, and the driver closed it",
				}),
			)
			expect(detailOf(status)).toMatchObject({
				dialog: "Print Options",
				closed: "yes",
				"dialog-screenshot": "/evidence/skip-objects-dialog/main.png",
				"dialog-tree": "/evidence/skip-objects-dialog/main.tree.md",
			})
			expect(studio.keysAtCapture[0]).toBe(0)
			expect(studio.keys).toEqual(["escape"])
			expect(studio.keyWindows).toEqual([otherWindowId])
			expect(studio.presses).toEqual([skipButtonIndex])
			expect(studio.shown).toEqual([])
		}),
	)

	it.live("tries only Escape on another window that ignores it", () =>
		Effect.gen(function* () {
			const studio = printing({ partsSkipOpens: "other", otherIgnoresEscape: true })
			const status = yield* run(studio, skip([61]))

			expect(reasonOf(status)).toEqual(
				Option.some({
					kind: "DialogOpen",
					message:
						"Studio opened Print Options when the driver pressed Parts Skip, and it stayed open after Escape",
				}),
			)
			expect(detailOf(status)).toMatchObject({ closed: "no" })
			expect(studio.keyWindows).toEqual([otherWindowId])
			expect(studio.presses).toEqual([skipButtonIndex])
			expect(studio.clicks).toEqual([])
		}),
	)

	it.live("saves evidence of a Skip Objects dialog it does not recognise, then closes it", () =>
		Effect.gen(function* () {
			const studio = printing({ skipLoads: "unrecognised" })
			const status = yield* run(studio, skip([61]))

			expect(reasonOf(status)).toEqual(
				Option.some({
					kind: "ControlMissing",
					message: "Studio's Skip Objects dialog shows nothing the driver recognises",
				}),
			)
			expect(detailOf(status)).toMatchObject({
				closed: "yes",
				"dialog-tree": "/evidence/skip-objects-dialog/main.tree.md",
			})
			expect(detailOf(status)).toHaveProperty("dialog")
			expect(studio.keysAtCapture[0]).toBe(0)
			expect(studio.keyWindows).toEqual([skipWindowId])
			expect(studio.skip).toEqual(Option.none())
		}),
	)

	it.live("presses nothing in another window that Skip opens, and closes both", () =>
		Effect.gen(function* () {
			const studio = printing({ skipOpens: "other" })
			const status = yield* run(studio, skip([61]))

			expect(failureOf(status)).toEqual(Option.some("DialogOpen"))
			expect(studio.keyWindows).toEqual([otherWindowId, skipWindowId])
			expect(studio.skippedSent).toEqual([])
			expect(studio.shown).toEqual([])
			expect(studio.skip).toEqual(Option.none())
		}),
	)
})
