import { describe, expect, it } from "vitest"
import { examplePrintJob } from "@/features/prints/example-print-job"
import {
	countNeedingDetails,
	designChoices,
	filterPrints,
	groupByStartDay,
} from "@/features/prints/print-list"
import { noDesign } from "@/features/prints/prints-search"

const benchy = examplePrintJob({ id: "benchy", plate: "Benchy" })
const coupon = examplePrintJob({ id: "coupon", designSlug: "hook", outcome: "failed" })
const unknown = examplePrintJob({ id: "unknown", designSlug: "hook", needsReview: true })
const jobs = [benchy, coupon, unknown]

const idsOf = (found: ReadonlyArray<{ readonly id: string }>) => found.map((job) => job.id)

describe("groupByStartDay", () => {
	it("puts a print across midnight under the Japan day it started on", () => {
		const acrossMidnight = examplePrintJob({
			startedAt: "2026-12-01T14:50:00.000Z",
			finishedAt: "2026-12-01T16:00:00.000Z",
		})
		const afterMidnight = examplePrintJob({ startedAt: "2026-12-01T15:10:00.000Z" })

		expect(groupByStartDay([afterMidnight, acrossMidnight])).toEqual([
			{ day: "2026-12-02", jobs: [afterMidnight] },
			{ day: "2026-12-01", jobs: [acrossMidnight] },
		])
	})
})

describe("filterPrints", () => {
	it("keeps every print without a filter", () => {
		expect(filterPrints(jobs, {})).toEqual(jobs)
	})

	it("keeps only prints without a design under no design", () => {
		expect(idsOf(filterPrints(jobs, { design: noDesign }))).toEqual(["benchy"])
	})

	it("joins the filters", () => {
		expect(idsOf(filterPrints(jobs, { design: "hook", result: "failed" }))).toEqual(["coupon"])
		expect(filterPrints(jobs, { design: "hook", result: "failed", needsDetails: true })).toEqual([])
	})
})

describe("countNeedingDetails", () => {
	it("counts under the other filters", () => {
		expect(countNeedingDetails(jobs, {})).toBe(1)
		expect(countNeedingDetails(jobs, { design: noDesign })).toBe(0)
	})
})

describe("designChoices", () => {
	it("offers printed designs once, and the chosen one without a print", () => {
		const designs = [{ slug: "hook", name: "Wall hook" }]

		expect(designChoices(jobs, designs, "gone")).toEqual([
			{ slug: "gone", name: "gone" },
			{ slug: "hook", name: "Wall hook" },
		])
	})
})
