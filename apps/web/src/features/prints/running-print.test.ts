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
		queueEntryId: undefined,
		slotLines: [],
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

	it("shows nothing when no print runs or the printer cannot be reached", () => {
		expect(runningPrint(status("finished"))).toBeUndefined()
		expect(runningPrint(status("printing", false))).toBeUndefined()
	})
})
