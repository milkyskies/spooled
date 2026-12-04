import { describe, expect, it } from "vitest"
import { canRetry, type Failure } from "@/models/failure"
import type { PrinterCommand, PrinterControl } from "@/models/printer-command"
import {
	failedCommand,
	fanStep,
	pendingCommand,
	pendingWords,
	printButtons,
} from "./printer-control-wording"

const command = (overrides: Partial<PrinterCommand>): PrinterCommand => ({
	order: { kind: "pause" },
	state: "pending",
	error: undefined,
	...overrides,
})

const failure = (retry: Failure["retry"]): Failure => ({
	kind: "NotConfirmed",
	message: "Studio didn't get the command through",
	retry,
	fix: "Look at Studio's window to see what it did",
})

const control = (latest: PrinterCommand): PrinterControl => ({ setUp: true, command: latest })

describe("printer control wording", () => {
	it("offers Pause and Stop while printing, and Resume and Stop while paused", () => {
		expect(printButtons("printing")).toEqual(["pause", "stop"])
		expect(printButtons("paused")).toEqual(["resume", "stop"])
		expect(printButtons("idle")).toEqual([])
	})

	it("names what a pending command waits for", () => {
		expect(pendingWords(command({ order: { kind: "pause" } }))).toBe("Pausing…")
		expect(
			pendingWords(command({ order: { kind: "temperature", heater: "bed", targetC: 60 } })),
		).toBe("Setting the bed to 60 °C…")
		expect(pendingWords(command({ order: { kind: "fan", fan: "part", percent: 50 } }))).toBe(
			"Setting the part cooling fan to 50%…",
		)
		expect(pendingWords(command({ order: { kind: "slot-load", slot: "A2" } }))).toBe("Loading A2…")
		expect(pendingWords(command({ order: { kind: "slot-unload", slot: "Ext" } }))).toBe(
			"Unloading the external spool…",
		)
	})

	it("treats only a pending command as pending", () => {
		expect(pendingCommand(control(command({})))).toEqual(command({}))
		expect(pendingCommand(control(command({ state: "confirmed" })))).toBeUndefined()
	})

	it("shows a failed pause while the print still runs, and drops it once the print has ended", () => {
		const failed = control(command({ state: "failed", error: failure("safe") }))

		expect(failedCommand(failed, "printing")?.error?.message).toBe(
			"Studio didn't get the command through",
		)
		expect(failedCommand(failed, "finished")).toBeUndefined()
	})

	it("offers Retry only when sending the command again is safe", () => {
		expect(canRetry(failure("safe"))).toBe(true)
		expect(canRetry(failure("after-fix"))).toBe(false)
		expect(canRetry(failure("never"))).toBe(false)
	})

	it("shows a failed setting while its control is offered: speed only during a print, heaters only outside one", () => {
		const failedOrder = (order: PrinterCommand["order"]) =>
			control(command({ order, state: "failed", error: failure("safe") }))

		expect(failedCommand(failedOrder({ kind: "speed", level: "sport" }), "idle")).toBeUndefined()
		expect(failedCommand(failedOrder({ kind: "speed", level: "sport" }), "printing")).toBeDefined()
		expect(
			failedCommand(failedOrder({ kind: "temperature", heater: "bed", targetC: 60 }), "printing"),
		).toBeUndefined()
		expect(
			failedCommand(failedOrder({ kind: "fan", fan: "part", percent: 50 }), "idle"),
		).toBeDefined()
	})

	it("moves a fan from its nearest ten percent step", () => {
		expect(fanStep(47, 1)).toBe(60)
		expect(fanStep(47, -1)).toBe(40)
		expect(fanStep(100, 1)).toBe(100)
		expect(fanStep(4, -1)).toBe(0)
	})

	it("keeps a failed skip in view while a print runs or waits, and names its objects for Retry", () => {
		const failed = control(
			command({
				order: { kind: "skip-objects", objectIds: [75] },
				state: "failed",
				error: failure("safe"),
			}),
		)

		expect(failedCommand(failed, "paused")?.order).toEqual({
			kind: "skip-objects",
			objectIds: [75],
		})
		expect(failedCommand(failed, "idle")).toBeUndefined()
	})
})
