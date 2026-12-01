import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { newPrintTracker, PrintChange, trackPrint } from "./print-tracker"

const at = (minute: number) => new Date(Date.UTC(2026, 10, 29, 10, minute))

const connected = PrinterEvent.Connected()

const reported = (status: PrinterStatus) => PrinterEvent.Reported({ status })

const changes = (events: ReadonlyArray<PrinterEvent>) => {
	let tracker = newPrintTracker

	return events.flatMap((event, minute) => {
		const [next, changed] = trackPrint(tracker, event, at(minute))
		tracker = next

		return changed
	})
}

const endedPrints = (events: ReadonlyArray<PrinterEvent>) =>
	changes(events)
		.filter(PrintChange.$is("Finished"))
		.map(({ print }) => print)

const startedPlates = (events: ReadonlyArray<PrinterEvent>) =>
	changes(events)
		.filter(PrintChange.$is("Started"))
		.map(({ plateName }) => plateName)

const printing = (taskId: string) =>
	reported({ gcodeState: "RUNNING", taskId, subtaskName: `plate-${taskId}`, progress: 10 })

const idle = reported({ gcodeState: "IDLE" })

describe("trackPrint", () => {
	it("reports nothing for a print that had already ended when the listener connected", () => {
		const ended = endedPrints([connected, reported({ gcodeState: "FINISH", taskId: "7" })])

		expect(ended).toEqual([])
	})

	it("does not claim to know the start of a print it joined partway", () => {
		const [print] = endedPrints([connected, printing("7"), reported({ gcodeState: "FINISH" })])

		expect(print).toMatchObject({ startKnown: false, startedAt: at(1) })
	})

	it("takes the start of a print it joined partway from the printer when it gives one", () => {
		const [print] = endedPrints([
			connected,
			reported({ gcodeState: "RUNNING", startTime: at(-30) }),
			reported({ gcodeState: "FINISH" }),
		])

		expect(print).toMatchObject({ startKnown: true, startedAt: at(-30) })
	})

	it("does not know when a print ended if that happened while disconnected", () => {
		const [print] = endedPrints([
			connected,
			idle,
			printing("7"),
			connected,
			reported({ gcodeState: "FINISH", taskId: "7", subtaskName: "plate-7" }),
		])

		expect(print).toMatchObject({ startKnown: true, finishedAt: Option.none() })
	})

	it("does not give one print the start of another that ran before a disconnection", () => {
		const [print] = endedPrints([
			connected,
			idle,
			printing("7"),
			connected,
			printing("8"),
			reported({ gcodeState: "FINISH" }),
		])

		expect(print).toMatchObject({ startKnown: false, startedAt: at(4) })
	})

	// A task id can stay the same from one print to the next.
	it("gives two prints with one task id different printer job ids", () => {
		const finish = reported({ gcodeState: "FINISH" })
		const [first, second] = endedPrints([
			connected,
			idle,
			printing("7"),
			finish,
			printing("7"),
			finish,
		])

		expect(first?.printerJobId).not.toBe(second?.printerJobId)
	})

	it("does not call a print cancelled because the one before it was", () => {
		const failed = reported({ gcodeState: "FAILED" })
		const ended = endedPrints([
			connected,
			idle,
			printing("7"),
			reported({ gcodeState: "FAILED", failReason: 50348044 }),
			printing("8"),
			reported({ failReason: 50348044 }),
			failed,
		])

		expect(ended.map((print) => print.outcome)).toEqual(["cancelled", "failed"])
	})

	it("keeps the file the printer named when the print was requested", () => {
		const [print] = endedPrints([
			connected,
			idle,
			PrinterEvent.PrintRequested({ fileUrl: "file:///media/usb0/cache/clip.gcode.3mf" }),
			printing("7"),
			reported({ gcodeState: "FINISH" }),
		])

		expect(print?.file.url).toEqual(Option.some("file:///media/usb0/cache/clip.gcode.3mf"))
	})

	// The reports before a print runs can still carry the name of the print before.
	it("reports a start once the print is running, under the name it has then", () => {
		const started = startedPlates([
			connected,
			reported({ gcodeState: "FINISH", subtaskName: "plate-old" }),
			reported({ gcodeState: "PREPARE" }),
			reported({ subtaskName: "plate-new" }),
			reported({ gcodeState: "RUNNING" }),
			reported({ gcodeState: "PAUSE" }),
			reported({ gcodeState: "RUNNING" }),
		])

		expect(started).toEqual(["plate-new"])
	})

	it("reports one start for a run seen again after a reconnect, and one for the next run", () => {
		const started = startedPlates([
			connected,
			printing("7"),
			connected,
			printing("7"),
			reported({ gcodeState: "FINISH" }),
			printing("7"),
		])

		expect(started).toEqual(["plate-7", "plate-7"])
	})

	it("reports the first layer once for a run whose start it saw", () => {
		const running = (layer: number) => reported({ gcodeState: "RUNNING", layer })
		const finish = reported({ gcodeState: "FINISH" })
		const firstLayers = changes([
			connected,
			// Joined partway, so what was on the printer at the start is not known.
			running(40),
			finish,
			// The earlier print's layer must not count for the next one.
			reported({ gcodeState: "PREPARE" }),
			reported({ gcodeState: "RUNNING" }),
			running(0),
			reported({ layer: 1 }),
			connected,
			running(2),
			finish,
		]).filter(PrintChange.$is("FirstLayer"))

		expect(firstLayers).toHaveLength(1)
	})
})
