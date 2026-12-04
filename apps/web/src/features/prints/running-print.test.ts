import { describe, expect, it } from "vitest"
import { runningPrint } from "@/features/prints/running-print"
import { type PrinterState, PrinterStatus } from "@/models/printer-status"

const status = (state: PrinterState, connected = true) =>
	new PrinterStatus({
		connected,
		state,
		plate: "hook-coupon",
		progressPercent: 42,
		remainingMinutes: 65,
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

describe("runningPrint", () => {
	it("shows a print that runs or is paused", () => {
		expect(runningPrint(status("printing"))).toEqual({
			label: "Printing",
			name: "hook-coupon",
			progress: "42%",
			left: "1 h 05 m left",
		})
		expect(runningPrint(status("paused"))?.label).toBe("Paused")
	})

	it("shows the printer's fault under the print", () => {
		const faulty = new PrinterStatus({
			...status("paused"),
			faults: [{ code: "0500-8099", text: "AI detected potential print shift or collapse." }],
		})

		expect(runningPrint(faulty)?.fault).toBe("AI detected potential print shift or collapse.")
		expect(runningPrint(status("paused"))?.fault).toBeUndefined()
	})

	it("shows nothing when no print runs or the printer cannot be reached", () => {
		expect(runningPrint(status("finished"))).toBeUndefined()
		expect(runningPrint(status("printing", false))).toBeUndefined()
	})
})
