import { describe, expect, it } from "vitest"
import { examplePrintJob } from "@/features/prints/example-print-job"
import type { PlateClearance } from "@/models/plate-clearance"
import { type PrinterState, PrinterStatus } from "@/models/printer-status"
import { railView } from "./rail-view"

const now = new Date("2026-12-05T06:00:00Z")

const status = (state: PrinterState) =>
	new PrinterStatus({
		connected: state !== "offline",
		state,
		plate: "Cable clip x12",
		progressPercent: 100,
		remainingMinutes: 0,
		layer: undefined,
		totalLayers: undefined,
		startedAt: undefined,
		updatedAt: undefined,
		faults: [],
		stage: undefined,
		nozzle: undefined,
		leftNozzle: undefined,
		rightNozzle: undefined,
		speed: undefined,
		bed: undefined,
		chamber: undefined,
		doorOpen: undefined,
		fans: [],
		queueEntryId: undefined,
		slotLines: [],
		startBlockedBy: undefined,
		amsUnits: [],
		feeds: [],
	})

const clearance = (state: PlateClearance["state"]): PlateClearance => ({
	state,
	clearedBy: undefined,
	changedAt: new Date("2026-12-05T05:02:00Z"),
})

const lastJob = {
	id: "019ab000-0000-7000-8000-000000000002",
	plate: "Cable clip x12",
	startedAt: "2026-12-05T03:00:00.000Z",
	finishedAt: "2026-12-05T05:01:00.000Z",
}

const jobs = [examplePrintJob(lastJob)]

describe("the printer rail", () => {
	it("says a finished print is on the bed until the plate is cleared", () => {
		expect(railView(status("finished"), clearance("not_cleared"), jobs, now)).toStrictEqual({
			kind: "on-bed",
			headline: "Done at 14:02",
			failed: false,
			onBed: "Cable clip x12 is on the bed",
			warning: undefined,
		})
	})

	it("says a failed print failed and asks for all the plastic off the plate", () => {
		const view = railView(status("failed"), clearance("unknown"), jobs, now)

		expect(view).toMatchObject({
			kind: "on-bed",
			headline: "Failed at 14:01",
			failed: true,
			warning: "Remove all plastic from the plate",
		})
	})

	it("is ready once the plate is cleared, with a line for the last print", () => {
		expect(railView(status("finished"), clearance("cleared"), jobs, now)).toStrictEqual({
			kind: "ready",
			last: {
				id: "019ab000-0000-7000-8000-000000000002",
				text: "Last: Cable clip x12, done 14:01 ✓",
				succeeded: true,
			},
		})
	})

	it("marks a failed last print with a cross", () => {
		const failed = [examplePrintJob({ ...lastJob, outcome: "failed", failureReason: "spaghetti" })]

		expect(railView(status("idle"), clearance("cleared"), failed, now)).toMatchObject({
			kind: "ready",
			last: { text: "Last: Cable clip x12, failed 14:01 ✗", succeeded: false },
		})
	})

	it("is ready when idle, even before the prints load", () => {
		expect(railView(status("idle"), undefined, undefined, now)).toStrictEqual({
			kind: "ready",
			last: undefined,
		})
	})

	it("keeps a running or offline printer as it was", () => {
		expect(railView(status("printing"), clearance("in_use"), jobs, now).kind).toBe("running")
		expect(railView(status("paused"), clearance("in_use"), jobs, now).kind).toBe("running")
		expect(railView(status("offline"), clearance("cleared"), jobs, now).kind).toBe("offline")
	})
})
