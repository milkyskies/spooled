import { describe, expect, it } from "vitest"
import { printingChecks, waivedTitle } from "@/features/now/printing-checks"
import { exampleQueueEntry } from "@/features/queue/example-queue-entry"
import { Readiness } from "@/models/readiness"

const ready = new Readiness({ ready: true, checks: [] })

const notReady = new Readiness({
	ready: false,
	checks: [
		{ kind: "slice", state: "pass", detail: undefined },
		{ kind: "temperatures", state: "fail", detail: "Too cold." },
		{ kind: "tested", state: "fail", detail: "Not tested." },
	],
})

describe("printingChecks", () => {
	it("names a printing run whose plate is not ready, and nothing else", () => {
		const found = printingChecks([
			exampleQueueEntry({ id: "waiting", readiness: notReady }),
			exampleQueueEntry({ id: "good", status: "printing", readiness: ready }),
			exampleQueueEntry({ id: "bad", status: "printing", readiness: notReady }),
			exampleQueueEntry({ id: "no plate", status: "printing" }),
		])

		expect(found.map(({ id, kind }) => [id, kind])).toEqual([["bad", "not-ready"]])
	})

	it("shows a run started with print anyway as waived, with the checks it waived", () => {
		const [waived] = printingChecks([
			exampleQueueEntry({
				id: "rain-cover",
				status: "printing",
				readiness: notReady,
				printAnyway: true,
			}),
		])

		expect(waived?.kind).toBe("waived")
		expect(waived?.checks.map(({ kind }) => kind)).toEqual(["temperatures", "tested"])
		expect(waived && waivedTitle(waived)).toBe("rain-cover is printing past 2 checks you waived")
	})
})
