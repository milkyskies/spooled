import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PrintStart, type PrintStartState } from "../models/print-start"
import { QueueEntryId } from "../models/queue-entry"
import { startOfRun } from "./run-link"

const sentAt = new Date("2026-12-05T05:04:30Z")

const start = (
	fields: {
		readonly state?: PrintStartState
		readonly sentAt?: Option.Option<Date>
		readonly runFirstSeenAt?: Option.Option<Date>
	} = {},
) =>
	new PrintStart({
		id: "start-1",
		queueEntryId: QueueEntryId.make("5d0f6a52-0f3f-4a0e-9d55-2a4a8f6d1c11"),
		plateName: "hangers",
		state: fields.state ?? "starting",
		error: Option.none(),
		mismatches: [],
		requestedAt: new Date("2026-12-05T05:00:00Z"),
		settledAt: Option.none(),
		sentAt: fields.sentAt ?? Option.some(sentAt),
		runFirstSeenAt: fields.runFirstSeenAt ?? Option.none(),
	})

const at = (offsetMs: number) => new Date(sentAt.getTime() + offsetMs)

describe("the start of a run", () => {
	it.each([
		["15 seconds before Send", -15_000],
		["at Send", 0],
		["5 minutes after Send", 300_000],
	])("is the start that pressed Send when the run is first seen %s", (_, offset) => {
		expect(startOfRun(Option.some(start()), at(offset))).toEqual(Option.some(start()))
	})

	it.each([
		["more than 15 seconds before Send", -15_001],
		["more than 5 minutes after Send", 300_001],
	])("is none when the run is first seen %s", (_, offset) => {
		expect(startOfRun(Option.some(start()), at(offset))).toEqual(Option.none())
	})

	it("is none for a start that never pressed Send", () => {
		expect(startOfRun(Option.some(start({ sentAt: Option.none() })), sentAt)).toEqual(Option.none())
	})

	it("is none for a start that already has its run", () => {
		const linked = start({ state: "started", runFirstSeenAt: Option.some(at(5_000)) })

		expect(startOfRun(Option.some(linked), at(60_000))).toEqual(Option.none())
	})

	it("is none without a start, as for a print started in Studio", () => {
		expect(startOfRun(Option.none(), sentAt)).toEqual(Option.none())
	})

	it("is a start that failed after Send", () => {
		const failed = start({ state: "failed" })

		expect(startOfRun(Option.some(failed), at(80_000))).toEqual(Option.some(failed))
	})
})
