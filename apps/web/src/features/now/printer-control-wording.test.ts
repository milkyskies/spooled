import { describe, expect, it } from "vitest"
import type { PrinterCommand, PrinterControl } from "@/models/printer-command"
import {
	failedCommand,
	pendingCommand,
	pendingWords,
	printButtons,
} from "./printer-control-wording"

const command = (overrides: Partial<PrinterCommand>): PrinterCommand => ({
	kind: "pause",
	lightOn: undefined,
	state: "pending",
	reason: undefined,
	...overrides,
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
		expect(pendingWords(command({ kind: "light", lightOn: false }))).toBe("Turning the light off…")
	})

	it("treats only a pending command as pending", () => {
		expect(pendingCommand(control(command({})))).toEqual(command({}))
		expect(pendingCommand(control(command({ state: "confirmed" })))).toBeUndefined()
	})

	it("shows a failed pause while the print still runs, and drops it once the print has ended", () => {
		const failed = control(
			command({ state: "failed", reason: "Studio didn't get the command through" }),
		)

		expect(failedCommand(failed, "printing")?.reason).toBe("Studio didn't get the command through")
		expect(failedCommand(failed, "finished")).toBeUndefined()
	})
})
