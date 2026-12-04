import { describe, expect, it } from "vitest"
import { PrinterStatus } from "@/models/printer-status"
import { printEndWording } from "./print-end"

const statusOf = (fields: Partial<ConstructorParameters<typeof PrinterStatus>[0]>) =>
	new PrinterStatus({
		connected: true,
		state: "printing",
		plate: undefined,
		progressPercent: undefined,
		remainingMinutes: undefined,
		layer: undefined,
		totalLayers: undefined,
		startedAt: undefined,
		updatedAt: undefined,
		faults: [],
		stage: undefined,
		nozzle: undefined,
		bed: undefined,
		chamber: undefined,
		leftNozzle: undefined,
		rightNozzle: undefined,
		speed: "standard",
		doorOpen: undefined,
		fans: [],
		queueEntryId: undefined,
		slotLines: [],
		startBlockedBy: undefined,
		amsUnits: [],
		feeds: [],
		...fields,
	})

// 16:33 on Friday 4 December 2026 in Japan.
const now = new Date("2026-12-04T07:33:00Z")

describe("printEndWording", () => {
	it("gives the clock time of a print that ends today", () => {
		expect(printEndWording(statusOf({ remainingMinutes: 309, updatedAt: now }), now)).toBe(
			"ends 21:42",
		)
	})

	it("names the day of a print that ends after midnight", () => {
		expect(printEndWording(statusOf({ remainingMinutes: 577, updatedAt: now }), now)).toBe(
			"ends Sat 02:10",
		)
	})

	it("gives no end while paused", () => {
		expect(
			printEndWording(statusOf({ state: "paused", remainingMinutes: 309, updatedAt: now }), now),
		).toBeUndefined()
	})

	it("says about in Sport mode", () => {
		expect(
			printEndWording(statusOf({ speed: "sport", remainingMinutes: 309, updatedAt: now }), now),
		).toBe("ends about 21:42")
	})

	it("says about when the report is over a minute old", () => {
		const reportedAt = new Date("2026-12-04T07:31:00Z")

		expect(printEndWording(statusOf({ remainingMinutes: 311, updatedAt: reportedAt }), now)).toBe(
			"ends about 21:42",
		)
	})
})
