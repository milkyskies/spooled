import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { distrusted } from "../models/plate-at-start"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { RunStart } from "../models/run-start"
import { newPrintTracker, PrintChange, rememberPlate, trackPrint } from "./print-tracker"
import { readingOf } from "./printer-reading"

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

	it("times an end heard after a disconnection by the confirmed task id of the run", () => {
		const ended = changes([
			connected,
			idle,
			printing("7"),
			connected,
			reported({ full: true, gcodeState: "FINISH", taskId: "7", subtaskName: "plate-7" }),
		]).filter(PrintChange.$is("Finished"))

		expect(ended).toMatchObject([
			{ heardLate: true, print: { startKnown: true, finishedAt: Option.some(at(4)) } },
		])
	})

	it("does not know when a print ended while disconnected if its task id is not confirmed", () => {
		const ended = changes([
			connected,
			reported({ gcodeState: "IDLE", taskId: "7" }),
			printing("7"),
			connected,
			reported({ full: true, gcodeState: "FINISH", taskId: "7", subtaskName: "plate-7" }),
		]).filter(PrintChange.$is("Finished"))

		expect(ended).toMatchObject([{ heardLate: false, print: { finishedAt: Option.none() } }])
	})

	it("does not record the end of the print before for a run that never ran", () => {
		const ended = endedPrints([
			connected,
			reported({ full: true, gcodeState: "FINISH", taskId: "6", subtaskName: "hotel" }),
			reported({ gcodeState: "PREPARE" }),
			connected,
			reported({ full: true, gcodeState: "FINISH", taskId: "6", subtaskName: "hotel" }),
		])

		expect(ended).toEqual([])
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

	it("reports no first layer after a dropped connection until a full report proves the run", () => {
		const run = { subtaskName: "hotel", taskId: "7", startTime: at(0) }
		const layer = reported({ ...run, gcodeState: "RUNNING", layer: 1 })
		const beforeDrop = [connected, idle, reported({ ...run, gcodeState: "PREPARE" }), connected]
		const firstLayers = (events: ReadonlyArray<PrinterEvent>) =>
			changes([...beforeDrop, ...events]).filter(PrintChange.$is("FirstLayer"))

		expect(firstLayers([layer])).toHaveLength(0)
		expect(
			firstLayers([reported({ ...run, full: true, gcodeState: "RUNNING", layer: 1 })]),
		).toHaveLength(1)
	})

	it("says whether it saw a start, and gives the printer's start time when it did not", () => {
		const starts = (events: ReadonlyArray<PrinterEvent>) =>
			changes(events)
				.filter(PrintChange.$is("Started"))
				.map(({ start }) => start)

		expect(starts([connected, idle, printing("7")])).toEqual([RunStart.Seen({ at: at(2) })])
		expect(
			starts([
				connected,
				reported({ gcodeState: "RUNNING", subtaskName: "hotel", startTime: at(-30) }),
			]),
		).toEqual([RunStart.Reported({ at: at(-30) })])
		expect(starts([connected, printing("7")])).toEqual([RunStart.Unknown()])
	})
})

describe("trackPrint, when the printer names a print after it appears", () => {
	// The printer still shows the ids of the print before while the next one is prepared.
	const before = [
		connected,
		reported({
			full: true,
			gcodeState: "FINISH",
			subtaskName: "hotel",
			taskId: "6",
			jobId: "6",
			startTime: at(-60),
		}),
	]
	const preparing = reported({ gcodeState: "PREPARE" })
	const running = reported({ gcodeState: "RUNNING" })
	const progressed = reported({ progress: 10 })
	const finish = reported({ gcodeState: "FINISH" })
	const taskId = reported({ taskId: "7" })
	const startTime = reported({ startTime: at(2) })
	const proof = reported({
		full: true,
		gcodeState: "RUNNING",
		subtaskName: "hotel",
		taskId: "7",
		startTime: at(2),
		progress: 20,
	})

	const tags = (events: ReadonlyArray<PrinterEvent>) => changes(events).map(({ _tag }) => _tag)

	// The part of a job id before the second is the id the printer gave, or "print" when it gave none.
	const summaries = (events: ReadonlyArray<PrinterEvent>) =>
		endedPrints(events).map(({ outcome, startKnown, finishedAt, printerJobId }) => ({
			outcome,
			startKnown,
			endKnown: Option.isSome(finishedAt),
			namedBy: printerJobId.split("-")[0],
		}))

	it.each([
		{ when: "a task id once it is running", id: "7", events: [preparing, running, taskId] },
		{ when: "a task id while preparing", id: "7", events: [preparing, taskId, running] },
		{
			when: "a task id and then a full report",
			id: "7",
			events: [preparing, running, taskId, proof],
		},
		{
			when: "a start time once it is running",
			id: "print",
			events: [preparing, running, startTime],
		},
		{ when: "a start time while preparing", id: "print", events: [preparing, startTime, running] },
		{
			when: "a start time and then a task id",
			id: "7",
			events: [preparing, running, startTime, taskId],
		},
	])("follows one print that gets $when", ({ id, events }) => {
		const sequence = [...before, ...events, progressed, finish]

		expect(tags(sequence)).toEqual(["Started", "Finished"])
		expect(summaries(sequence)).toEqual([
			{ outcome: "success", startKnown: true, endKnown: true, namedBy: id },
		])
	})

	it("names the print by a task id that arrives with its end", () => {
		const [print] = endedPrints([
			...before,
			preparing,
			running,
			reported({ gcodeState: "FINISH", taskId: "7" }),
		])

		expect(print?.printerJobId).toMatch(/^7-/u)
	})

	it("keeps the first job id that holds an id of the printer", () => {
		const [print] = endedPrints([
			...before,
			preparing,
			running,
			reported({ jobId: "70" }),
			taskId,
			finish,
		])

		expect(print?.printerJobId).toMatch(/^70-/u)
	})

	it("keeps showing the start of an ended print once the printer names it", () => {
		const events = [
			...before,
			preparing,
			running,
			finish,
			reported({ full: true, gcodeState: "FINISH", subtaskName: "hotel", taskId: "7" }),
		]
		const tracker = events.reduce(
			(held, event, minute) => trackPrint(held, event, at(minute))[0],
			newPrintTracker,
		)

		expect(readingOf(tracker).startedAt).toEqual(Option.some(at(2)))
	})

	it("follows the print that a report without a state shows in place of the held one", () => {
		const sequence = [
			connected,
			idle,
			preparing,
			printing("7"),
			reported({ taskId: "8", progress: 2 }),
			finish,
		]

		expect(tags(sequence)).toEqual(["Started", "EndNotSeen", "Started", "Finished"])
		expect(summaries(sequence)).toEqual([
			{ outcome: "success", startKnown: false, endKnown: true, namedBy: "8" },
		])
	})

	it("waits for a state before it follows another print on a new connection", () => {
		const sequence = [connected, idle, printing("7"), connected, reported({ taskId: "8" })]

		expect(tags(sequence)).toEqual(["Started", "EndNotSeen"])
	})
})

describe("trackPrint, when a run holds an id from before it appeared", () => {
	const finishedBefore = [
		connected,
		reported({
			full: true,
			gcodeState: "FINISH",
			subtaskName: "hotel",
			taskId: "6",
			progress: 100,
		}),
	]
	const preparing = reported({ gcodeState: "PREPARE" })
	const running = reported({ gcodeState: "RUNNING" })
	const progressed = reported({ progress: 10 })
	const finish = reported({ gcodeState: "FINISH", progress: 100 })
	const full = (gcodeState: string, taskId: string) =>
		reported({
			full: true,
			gcodeState,
			subtaskName: "hotel",
			taskId,
			progress: gcodeState === "FINISH" ? 100 : 20,
		})

	const results = (events: ReadonlyArray<PrinterEvent>) => ({
		unseen: changes(events).filter(PrintChange.$is("EndNotSeen")).length,
		ended: endedPrints(events).map(({ outcome, startKnown, finishedAt }) => ({
			outcome,
			startKnown,
			endKnown: Option.isSome(finishedAt),
		})),
	})
	const oneSuccess = (endKnown: boolean) => ({
		unseen: 0,
		ended: [{ outcome: "success", startKnown: true, endKnown }],
	})

	describe.each([
		// A reprint's id is the one shown before, so it stays provisional and cannot time the end.
		{ when: "a reprint with the same id", id: "6", early: [], endTimed: false },
		{
			when: "an id sent just before it prepares",
			id: "7",
			early: [reported({ taskId: "7" })],
			endTimed: true,
		},
	])("$when", ({ id, early, endTimed }) => {
		const dropped = [...finishedBefore, ...early, preparing, running, progressed, connected]

		it("is settled by the finish shown after a dropped connection", () => {
			expect(results([...dropped, full("FINISH", id)])).toStrictEqual(oneSuccess(endTimed))
		})

		it("is followed on by the running report shown after a dropped connection", () => {
			expect(results([...dropped, full("RUNNING", id), finish])).toStrictEqual(oneSuccess(true))
		})
	})

	it.each([
		{ when: "the printer shows the old one as it prepares", start: finishedBefore },
		{ when: "spooled restarts while it prepares", start: [connected] },
	])("takes the id that arrives once it runs, when $when", ({ start }) => {
		const events = [
			...start,
			full("PREPARE", "6"),
			running,
			reported({ taskId: "7" }),
			progressed,
			finish,
		]
		const [print] = endedPrints(events)

		expect(results(events)).toStrictEqual(oneSuccess(true))
		expect(print?.printerJobId).toMatch(/^7-/u)
	})

	// The printer can still show the start of the print before while it prepares the next one.
	it("does not time a print by a start shown as it prepares after a restart", () => {
		const [print] = endedPrints([
			connected,
			reported({ full: true, gcodeState: "PREPARE", subtaskName: "hotel", startTime: at(-600) }),
			running,
			finish,
		])

		expect(print).toMatchObject({ startKnown: true, startedAt: at(1) })
	})

	it("takes the id that follows a running report with the old one", () => {
		const events = [
			...finishedBefore,
			preparing,
			full("RUNNING", "6"),
			reported({ taskId: "7" }),
			finish,
		]
		const [print] = endedPrints(events)

		expect(results(events)).toStrictEqual(oneSuccess(true))
		expect(print?.printerJobId).toMatch(/^7-/u)
	})
})

describe("rememberPlate", () => {
	const trackerAfter = (events: ReadonlyArray<PrinterEvent>, from = newPrintTracker) =>
		events.reduce((tracker, event, minute) => trackPrint(tracker, event, at(minute))[0], from)

	const first = distrusted("the first answer")

	const run = { subtaskName: "hotel", taskId: "7", startTime: at(0) }

	const remembered = rememberPlate(
		trackerAfter([connected, idle, reported({ ...run, gcodeState: "RUNNING", progress: 10 })]),
		first,
	)

	const finishedPlate = (events: ReadonlyArray<PrinterEvent>) => {
		const [, ended] = trackPrint(
			trackerAfter(events, remembered),
			reported({ gcodeState: "FINISH" }),
			at(60),
		)

		return ended.filter(PrintChange.$is("Finished")).map(({ print }) => print.plate)
	}

	it("keeps the first answer for a run", () => {
		const again = rememberPlate(remembered, distrusted("a later answer"))

		expect(again.run).toEqual(remembered.run)
	})

	it("gives the plate to the finished print of a run it never lost sight of", () => {
		expect(finishedPlate([])).toEqual([Option.some(first)])
	})

	it("gives the plate after a reconnection once a full report proves the run", () => {
		const proof = reported({ ...run, full: true, gcodeState: "RUNNING", progress: 20 })

		expect(finishedPlate([connected, proof])).toEqual([Option.some(first)])
	})

	it("keeps a run open after a reconnection until a full report", () => {
		const partial = reported({ ...run, gcodeState: "RUNNING", progress: 20 })

		expect(finishedPlate([connected, partial])).toEqual([])
	})

	it("withholds the plate after a reconnection when a full report cannot prove the run", () => {
		const untimed = reported({ full: true, taskId: "7", gcodeState: "RUNNING", progress: 20 })
		const [plate] = finishedPlate([connected, untimed])

		expect(plate).toMatchObject(
			Option.some({ reason: expect.stringContaining("do not prove that this is the same print") }),
		)
	})

	// A print cannot have started after spooled first saw it.
	it("takes no start from a printer clock that is ahead of the first report", () => {
		const [start] = changes([
			connected,
			reported({ gcodeState: "RUNNING", subtaskName: "hotel", startTime: at(30) }),
		])
			.filter(PrintChange.$is("Started"))
			.map((change) => change.start)

		expect(start).toEqual(RunStart.Unknown())
	})

	describe("the layer a print reached", () => {
		const layered = (layer: number, progress: number, totalLayers = 355) =>
			reported({
				gcodeState: "RUNNING",
				taskId: "7",
				subtaskName: "hotel",
				progress,
				layer,
				totalLayers,
			})

		it("keeps the highest layer of a print that failed at layer 350 of 355", () => {
			const [print] = endedPrints([
				connected,
				idle,
				layered(1, 1),
				layered(120, 40),
				layered(350, 99),
				reported({ gcodeState: "FAILED" }),
			])

			expect(print).toMatchObject({ lastLayer: Option.some(350), layerCount: Option.some(355) })
		})

		it("does not take a layer the printer reset to 0 as the print ended", () => {
			const [print] = endedPrints([
				connected,
				idle,
				layered(1, 1),
				layered(350, 99),
				reported({ gcodeState: "FAILED", layer: 0 }),
			])

			expect(print?.lastLayer).toEqual(Option.some(350))
		})

		it("ignores the layer of the print before, shown at 0 or 100 percent as the new print starts", () => {
			const [print] = endedPrints([
				connected,
				idle,
				layered(357, 0, 357),
				layered(357, 100, 357),
				layered(2, 3),
				reported({ gcodeState: "FAILED" }),
			])

			expect(print).toMatchObject({ lastLayer: Option.some(2), layerCount: Option.some(355) })
		})

		it("knows no layer for a print that never reported one", () => {
			const [print] = endedPrints([
				connected,
				idle,
				printing("7"),
				reported({ gcodeState: "FAILED" }),
			])

			expect(print?.lastLayer).toEqual(Option.none())
		})
	})

	describe("faults of a run", () => {
		const shift = { attr: 0x05008000, code: 0x00020099 }
		const keys = (events: ReadonlyArray<PrinterEvent>) =>
			(endedPrints(events)[0]?.faults ?? Option.none()).pipe(
				Option.map((faults) => faults.map(({ key }) => key)),
			)

		it("keeps a fault the printer drops as the print ends", () => {
			expect(
				keys([
					connected,
					idle,
					printing("7"),
					reported({ hms: [shift] }),
					reported({ gcodeState: "FAILED", hms: [] }),
				]),
			).toEqual(Option.some(["0500800000020099"]))
		})

		it("ignores a fault that was listed before the print began", () => {
			expect(
				keys([
					connected,
					reported({ gcodeState: "IDLE", hms: [shift] }),
					printing("7"),
					reported({ gcodeState: "FAILED" }),
				]),
			).toEqual(Option.some([]))
		})

		it("takes a cancel echo for no fault", () => {
			expect(
				keys([
					connected,
					idle,
					printing("7"),
					reported({ gcodeState: "FAILED", printError: 0x0300400c }),
				]),
			).toEqual(Option.some([]))
		})
	})
})
