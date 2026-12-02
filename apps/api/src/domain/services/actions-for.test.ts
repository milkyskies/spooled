import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PrintEvent, PrintEventId } from "../models/print-event"
import { actionsFor } from "./actions-for"

const event = (kind: PrintEvent["kind"], plateName: Option.Option<string>) =>
	new PrintEvent({
		id: PrintEventId.make("01902d4e-7a1c-7c3f-bf2a-000000000001"),
		kind,
		key: "k",
		printerJobId: Option.none(),
		printJobId: Option.none(),
		plateName,
		occurredAt: new Date(0),
	})

describe("actionsFor", () => {
	it("moves the queue entry of the plate that started", () => {
		expect(actionsFor(event("print_started", Option.some("body")))).toStrictEqual([
			{ kind: "move_queue_entry", subject: "body" },
		])
	})

	it("has nothing to move for a print that names no plate", () => {
		expect(actionsFor(event("print_started", Option.none()))).toStrictEqual([])
	})

	it("leads to no work yet when a print ends", () => {
		expect(actionsFor(event("print_ended", Option.some("body")))).toStrictEqual([])
	})
})
