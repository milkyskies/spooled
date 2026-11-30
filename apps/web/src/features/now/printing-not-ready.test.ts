import { describe, expect, it } from "vitest"
import { printingNotReady } from "@/features/now/printing-not-ready"
import { exampleQueueEntry } from "@/features/queue/example-queue-entry"
import { Readiness } from "@/models/readiness"

const ready = new Readiness({ ready: true, checks: [] })

const notReady = new Readiness({ ready: false, checks: [] })

describe("printingNotReady", () => {
	it("warns about a printing run whose plate is not ready, and about nothing else", () => {
		const warned = printingNotReady([
			exampleQueueEntry({ id: "waiting", readiness: notReady }),
			exampleQueueEntry({ id: "good", status: "printing", readiness: ready }),
			exampleQueueEntry({ id: "bad", status: "printing", readiness: notReady, printAnyway: true }),
			exampleQueueEntry({ id: "no plate", status: "printing" }),
		])

		expect(warned.map((entry) => entry.id)).toEqual(["bad"])
	})
})
