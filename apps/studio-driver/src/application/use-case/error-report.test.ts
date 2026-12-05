import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import type { Command } from "../../domain/models/command"
import type { Failure } from "../../domain/models/failure"
import { ErrorInbox, type ErrorReport } from "../../domain/services/error-inbox"
import { fakeStudioLayer, makeFakeStudio } from "../../test-support/fake-studio"
import { settled } from "../../test-support/settled-command"
import { failureReport } from "./error-report"
import { submitCommand } from "./submit-command"

// Every failed command is sent to the error inbox once, after its status is saved. A send that fails never changes the command's own status.

const recordingInbox = (reports: Array<ErrorReport>, fails = false) =>
	Layer.succeed(ErrorInbox, {
		report: (report) =>
			Effect.sync(() => {
				reports.push(report)
			}).pipe(Effect.andThen(fails ? Effect.die("the inbox is down") : Effect.void)),
	})

const run = (command: Command, reports: Array<ErrorReport>, fails = false) =>
	Effect.gen(function* () {
		const { id } = yield* submitCommand(command)
		const status = yield* settled(id)

		// The send is forked after the save, so it lands a moment after the status settles.
		for (let poll = 0; poll < 200 && reports.length === 0; poll++) yield* Effect.sleep("1 millis")

		return { id, status }
	}).pipe(
		Effect.provide(
			Layer.mergeAll(fakeStudioLayer(studioShowingResume()), recordingInbox(reports, fails)),
		),
	)

// Studio shows Resume, so a pause fails with BadRequest, and the fake evidence names a screenshot.
const studioShowingResume = () => {
	const pausedTree = makeFakeStudio().tree.replace('help="Pause"', 'help="Resume"')

	return makeFakeStudio({ tree: pausedTree, deviceTree: pausedTree })
}

const pause: Command = { kind: "pause" }

describe("a failed command", () => {
	it.live("is reported once, with the command id as its event id", () =>
		Effect.gen(function* () {
			const reports: Array<ErrorReport> = []
			const { id, status } = yield* run(pause, reports)

			expect(status.state).toBe("failed")
			yield* Effect.sleep("20 millis")
			expect(reports).toHaveLength(1)
			expect(reports[0]).toMatchObject({
				project: "spooled",
				eventId: id,
				fingerprint: "driver:BadRequest:pause",
				kind: "BadRequest",
				message: "Studio shows Resume, so the print is already paused",
				fix: "Read the printer's state before choosing the command",
				evidence: "/evidence/pause/main.png",
			})
		}),
	)

	it.live("keeps its failed status when the inbox fails", () =>
		Effect.gen(function* () {
			const reports: Array<ErrorReport> = []
			const { id, status } = yield* run(pause, reports, true)

			expect(status.state).toBe("failed")
			expect(Option.isSome(status.error)).toBe(true)
			expect(reports).toHaveLength(1)
			expect(reports[0]?.eventId).toBe(id)
		}),
	)
})

describe("a command that is sent", () => {
	it.live("is not reported", () =>
		Effect.gen(function* () {
			const reports: Array<ErrorReport> = []
			const { id } = yield* submitCommand(pause)
			const status = yield* settled(id)

			yield* Effect.sleep("20 millis")
			expect(status.state).toBe("sent")
			expect(reports).toEqual([])
		}).pipe(Effect.provide(Layer.mergeAll(fakeStudioLayer(makeFakeStudio()), recordingInbox([])))),
	)
})

describe("failureReport", () => {
	const failure: Failure = {
		kind: "NotConfirmed",
		message: "Studio did not finish the command",
		retry: "never",
		fix: "Read the printer's state",
		detail: {
			evidence: "/home/onesc/.local/state/spooled-studio-driver/evidence/7",
			screenshot: "/home/onesc/.local/state/spooled-studio-driver/evidence/7/main.png",
		},
	}

	it("prefers the evidence folder, then a screenshot", () => {
		expect(failureReport("id-1", "print-send", failure).evidence).toBe(
			"/home/onesc/.local/state/spooled-studio-driver/evidence/7",
		)

		const shotOnly = { ...failure, detail: { "screenshot-2": "/e/7/dialog.png" } }
		expect(failureReport("id-1", "print-send", shotOnly).evidence).toBe("/e/7/dialog.png")
	})

	it("leaves out evidence that is not an absolute path, which the inbox would refuse", () => {
		const notSaved = {
			...failure,
			detail: { evidence: "Studio was not running, so nothing was saved" },
		}

		expect(failureReport("id-1", "print-send", notSaved).evidence).toBeUndefined()
	})

	it("leaves out the fix when the failure has none", () => {
		const { fix: _fix, ...bare } = failure

		expect("fix" in failureReport("id-1", "pause", bare)).toBe(false)
	})

	it("cuts fields to the inbox's limits", () => {
		const long = { ...failure, message: "m".repeat(5000), fix: "f".repeat(5000) }
		const report = failureReport("id-1", "pause", long)

		expect(report.message.length).toBeLessThanOrEqual(2000)
		expect(report.fix?.length).toBeLessThanOrEqual(1000)
		expect(report.fingerprint?.length).toBeLessThanOrEqual(200)
	})
})
