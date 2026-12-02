import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { HeldValue } from "../models/held-value"
import { PrinterEvent, type PrinterStatus } from "../models/printer-report"
import { newPrintTracker, PrintChange, runToStore, trackPrint } from "./print-tracker"

// Walks the tables under "Running prints" in docs/data-model-phase-2.md.

const at = (minute: number) => new Date(Date.UTC(2026, 10, 29, 10, minute))

const connected = PrinterEvent.Connected()

const reported = (status: PrinterStatus) => PrinterEvent.Reported({ status })

const idle = reported({ gcodeState: "IDLE" })

const preparing = reported({ gcodeState: "PREPARE", subtaskName: "hotel" })

const running = (status: PrinterStatus = {}) =>
	reported({ gcodeState: "RUNNING", subtaskName: "hotel", progress: 10, ...status })

const showing = (status: PrinterStatus) =>
	reported({ full: true, gcodeState: "FINISH", subtaskName: "hotel", progress: 100, ...status })

const follow = (events: ReadonlyArray<PrinterEvent>) => {
	let tracker = newPrintTracker
	const changes = events.flatMap((event, minute) => {
		const [next, changed] = trackPrint(tracker, event, at(minute))
		tracker = next

		return changed
	})

	// Plain values, because a failing comparison of two options never finishes printing.
	return { changes, record: Option.getOrUndefined(runToStore(tracker)) }
}

const unknown = HeldValue.Unknown()

const provisional = <A>(value: A) => HeldValue.Provisional({ value })

const confirmed = <A>(value: A) => HeldValue.Confirmed({ value })

// The values that tell prints apart. Each one follows the same table.
const identifiers = [
	{
		name: "task id",
		field: "taskId",
		held: "6",
		other: "7",
		give: (value: "held" | "other"): PrinterStatus => ({ taskId: value === "held" ? "6" : "7" }),
	},
	{
		name: "start time",
		field: "startTime",
		held: at(-60),
		other: at(-5),
		give: (value: "held" | "other"): PrinterStatus => ({
			startTime: value === "held" ? at(-60) : at(-5),
		}),
	},
] as const

type Holding = "unknown" | "provisional" | "confirmed"

type Message = "nothing" | "held" | "other"

type Cell = {
	readonly holds: Holding
	readonly connection: "unbroken" | "reconnected"
	readonly message: Message
	// None when the message shows another print.
	readonly becomes: Option.Option<{ readonly holds: Holding; readonly value: "held" | "other" }>
}

const another = Option.none()

const same = (holds: Holding, value: "held" | "other" = "held") => Option.some({ holds, value })

const table: ReadonlyArray<Cell> = [
	{ holds: "unknown", connection: "unbroken", message: "nothing", becomes: same("unknown") },
	{
		holds: "unknown",
		connection: "unbroken",
		message: "other",
		becomes: same("confirmed", "other"),
	},
	{ holds: "unknown", connection: "reconnected", message: "nothing", becomes: another },
	{ holds: "unknown", connection: "reconnected", message: "other", becomes: another },
	{
		holds: "provisional",
		connection: "unbroken",
		message: "nothing",
		becomes: same("provisional"),
	},
	{ holds: "provisional", connection: "unbroken", message: "held", becomes: same("provisional") },
	{
		holds: "provisional",
		connection: "unbroken",
		message: "other",
		becomes: same("confirmed", "other"),
	},
	{ holds: "provisional", connection: "reconnected", message: "nothing", becomes: another },
	{
		holds: "provisional",
		connection: "reconnected",
		message: "held",
		becomes: same("provisional"),
	},
	{ holds: "provisional", connection: "reconnected", message: "other", becomes: another },
	{ holds: "confirmed", connection: "unbroken", message: "nothing", becomes: same("confirmed") },
	{ holds: "confirmed", connection: "unbroken", message: "held", becomes: same("confirmed") },
	{ holds: "confirmed", connection: "unbroken", message: "other", becomes: another },
	{ holds: "confirmed", connection: "reconnected", message: "nothing", becomes: another },
	{ holds: "confirmed", connection: "reconnected", message: "held", becomes: same("confirmed") },
	{ holds: "confirmed", connection: "reconnected", message: "other", becomes: another },
]

describe.each(identifiers)("what a run holds as its $name", (identifier) => {
	// A running print that holds the value in the given way.
	const holding: Record<Holding, ReadonlyArray<PrinterEvent>> = {
		unknown: [connected, idle, running()],
		provisional: [connected, showing(identifier.give("held")), preparing, running()],
		confirmed: [connected, idle, running(identifier.give("held"))],
	}

	const expected = (holds: Holding, value: "held" | "other") => {
		const given = identifier[value]
		const states = {
			unknown,
			provisional: provisional(given),
			confirmed: confirmed(given),
		}

		return states[holds]
	}

	it.each(table)("$holds, $connection, the printer gives $message", (cell) => {
		const given = cell.message === "nothing" ? {} : identifier.give(cell.message)
		const message = {
			unbroken: [reported({ progress: 20, ...given })],
			reconnected: [connected, running({ full: true, progress: 20, ...given })],
		}

		const { changes, record } = follow([...holding[cell.holds], ...message[cell.connection]])

		expect(changes.some(PrintChange.$is("EndNotSeen"))).toBe(Option.isNone(cell.becomes))

		if (Option.isNone(cell.becomes)) return

		expect(record?.[identifier.field]).toStrictEqual(
			expected(cell.becomes.value.holds, cell.becomes.value.value),
		)
	})
})

describe("when a value the printer gives is confirmed", () => {
	const shownBefore = {
		another: [connected, showing({ taskId: "6" }), preparing],
		"the same": [connected, showing({ taskId: "7" }), preparing],
		"not seen": [connected, preparing],
	}

	it.each([
		{ before: "another", gcodeState: "RUNNING", layer: 0, holds: confirmed("7") },
		{ before: "another", gcodeState: "PAUSE", layer: 0, holds: provisional("7") },
		{ before: "another", gcodeState: "PAUSE", layer: 2, holds: provisional("7") },
		{ before: "the same", gcodeState: "RUNNING", layer: 0, holds: provisional("7") },
		{ before: "the same", gcodeState: "RUNNING", layer: 1, holds: provisional("7") },
		{ before: "the same", gcodeState: "RUNNING", layer: 2, holds: confirmed("7") },
		{ before: "not seen", gcodeState: "RUNNING", layer: 0, holds: provisional("7") },
		{ before: "not seen", gcodeState: "RUNNING", layer: 2, holds: confirmed("7") },
	] as const)(
		"shown before: $before, in $gcodeState at layer $layer",
		({ before, gcodeState, layer, holds }) => {
			const { record } = follow([
				...shownBefore[before],
				running({ gcodeState, layer, taskId: "7" }),
			])

			expect(record?.taskId).toStrictEqual(holds)
		},
	)

	it("confirms a held value once the first layer is behind, though no message repeats it", () => {
		const { record } = follow([
			connected,
			showing({ taskId: "7" }),
			preparing,
			running(),
			reported({ layer: 2 }),
		])

		expect(record?.taskId).toStrictEqual(confirmed("7"))
	})

	it.each([
		{ progress: 0, layer: 357 },
		{ progress: 100, layer: 357 },
	])("confirms nothing from a layer left over at $progress percent", ({ progress, layer }) => {
		const { record } = follow([connected, running({ full: true, taskId: "6", progress, layer })])

		expect(record?.taskId).toStrictEqual(provisional("6"))
	})
})

describe("an end the printer shows on a new connection", () => {
	const finishedBefore = [connected, showing({ taskId: "6" })]
	const finishOf = (taskId: string, gcodeState = "FINISH") => [
		connected,
		showing({ taskId, gcodeState }),
	]
	const tags = (events: ReadonlyArray<PrinterEvent>) =>
		follow(events).changes.map(({ _tag }) => _tag)

	it.each([
		{ what: "a finish", events: [...finishedBefore, preparing, ...finishOf("6")] },
		{ what: "a failure", events: [...finishedBefore, preparing, ...finishOf("6", "FAILED")] },
		{
			what: "a finish when spooled never saw the printer at rest",
			events: [connected, showing({ taskId: "6", gcodeState: "PREPARE" }), ...finishOf("6")],
		},
	])("records nothing for $what that can be the earlier print's", ({ events }) => {
		expect(tags(events)).toStrictEqual([])
	})

	it("does not settle a paused print on an end that can be the earlier print's", () => {
		const events = [
			...finishedBefore,
			preparing,
			running({ gcodeState: "PAUSE" }),
			...finishOf("6"),
		]

		expect(tags(events)).toStrictEqual(["Started", "EndNotSeen"])
	})

	it("settles a print that was seen running", () => {
		const events = [...finishedBefore, preparing, running(), ...finishOf("6")]

		expect(tags(events)).toStrictEqual(["Started", "Finished"])
	})

	it("settles a print whose id is not the earlier print's, though it was not seen running", () => {
		const events = [...finishedBefore, reported({ taskId: "7" }), preparing, ...finishOf("7")]

		expect(tags(events)).toStrictEqual(["Finished"])
	})
})
