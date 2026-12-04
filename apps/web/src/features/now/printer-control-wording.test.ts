import { describe, expect, it } from "vitest"
import { canRetry, type Failure } from "@/models/failure"
import { orderOf, type PrinterCommand, type PrinterControl } from "@/models/printer-command"
import {
	failedCommand,
	pendingCommand,
	pendingWords,
	printButtons,
} from "./printer-control-wording"

const command = (overrides: Partial<PrinterCommand>): PrinterCommand => ({
	kind: "pause",
	objectIds: [],
	slot: undefined,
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
		expect(pendingWords(command({ kind: "pause" }))).toBe("Pausing…")
		expect(pendingWords(command({ kind: "slot-load", slot: "A2" }))).toBe("Loading A2…")
		expect(pendingWords(command({ kind: "slot-unload", slot: "Ext" }))).toBe(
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

	it("keeps a failed skip in view while a print runs or waits, and names its objects for Retry", () => {
		const failed = control(
			command({ kind: "skip-objects", objectIds: [75], state: "failed", error: failure("safe") }),
		)

		expect(failedCommand(failed, "paused")?.kind).toBe("skip-objects")
		expect(failedCommand(failed, "idle")).toBeUndefined()
		expect(orderOf(command({ kind: "skip-objects", objectIds: [75] }))).toEqual({
			kind: "skip-objects",
			objectIds: [75],
		})
		expect(orderOf(command({ kind: "skip-objects", objectIds: [] }))).toBeUndefined()
	})
})
