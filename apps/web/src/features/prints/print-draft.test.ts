import { describe, expect, test } from "vitest"
import { examplePrintJob } from "@/features/prints/example-print-job"
import {
	correctionOf,
	draftOf,
	isValid,
	newerFields,
	problemsOf,
	rebase,
	totalGrams,
} from "@/features/prints/print-draft"

const spoolId = "019ab000-0000-7000-8000-00000000000a"
const otherSpoolId = "019ab000-0000-7000-8000-00000000000b"

describe("correctionOf", () => {
	const job = examplePrintJob({ startedAt: "2026-12-01T03:00:41.123Z" })
	const draft = draftOf(job)

	test("sends nothing when nothing changed, although the form shows whole minutes", () => {
		expect(correctionOf(job, draft, true)).toBeUndefined()
	})

	test("sends only the fields that changed", () => {
		expect(correctionOf(job, { ...draft, notes: " weighed " }, true)).toEqual({ notes: "weighed" })
	})

	test("sends every spool and the switch when grams changed", () => {
		const spools = [
			{ row: spoolId, spoolId, grams: "15,5" },
			{ row: "added-1", spoolId: otherSpoolId, grams: "2" },
		]

		expect(correctionOf(job, { ...draft, spools }, false)).toEqual({
			filaments: [
				{ spoolId, grams: 15.5 },
				{ spoolId: otherSpoolId, grams: 2 },
			],
			changeSpoolWeights: false,
		})
	})

	test("does not count another spelling of the same grams as a change", () => {
		const spools = [{ row: spoolId, spoolId, grams: "12.50" }]

		expect(correctionOf(job, { ...draft, spools }, true)).toBeUndefined()
	})

	test("reads the time fields as Japan time and an empty one as not known", () => {
		expect(
			correctionOf(
				job,
				{ ...draft, startedAt: "2026-12-01T09:30", finishedAt: "", minutes: "" },
				true,
			),
		).toEqual({ startedAt: "2026-12-01T09:30:00+09:00", finishedAt: null, minutes: null })
	})

	test("clears a text, a nozzle and the needs-details mark", () => {
		const unfinished = examplePrintJob({
			needsReview: true,
			failureReason: "Warped",
			leftNozzleKey: "left-04",
		})

		expect(
			correctionOf(
				unfinished,
				{
					...draftOf(unfinished),
					failureReason: "",
					leftNozzleKey: "",
					detailsComplete: true,
				},
				true,
			),
		).toEqual({ failureReason: null, leftNozzleKey: null, needsReview: false })
	})

	test("never sends the needs-details mark of a print that has none", () => {
		expect(correctionOf(job, { ...draft, detailsComplete: true }, true)).toBeUndefined()
	})
})

describe("problemsOf", () => {
	const draft = draftOf(examplePrintJob())

	test("accepts a print as it is, and one without spools, end or minutes", () => {
		expect(isValid(problemsOf(draft))).toBe(true)
		expect(isValid(problemsOf({ ...draft, spools: [], finishedAt: "", minutes: "" }))).toBe(true)
	})

	test.each(["", "0", "0.004", "-3", "abc", "100000000"])("refuses %j as grams", (grams) => {
		expect(problemsOf({ ...draft, spools: [{ row: "a", spoolId, grams }] }).spools.has("a")).toBe(
			true,
		)
	})

	test("refuses a row without a spool and a spool listed twice", () => {
		const problems = problemsOf({
			...draft,
			spools: [
				{ row: "a", spoolId: "", grams: "1" },
				{ row: "b", spoolId, grams: "1" },
				{ row: "c", spoolId, grams: "2" },
			],
		})

		expect([...problems.spools.keys()]).toEqual(["a", "b", "c"])
	})

	test("refuses minutes that are not whole and a missing start", () => {
		const problems = problemsOf({ ...draft, minutes: "1.5", startedAt: "" })

		expect(problems.minutes).toBeDefined()
		expect(problems.startedAt).toBeDefined()
		expect(isValid(problems)).toBe(false)
	})
})

describe("a print that changed since the form opened", () => {
	const opened = examplePrintJob({ notes: "old", minutes: 60 })
	const latest = examplePrintJob({ notes: "theirs", minutes: 61, purpose: "stock" })
	const typed = { ...draftOf(opened), notes: "mine", bedKey: "textured-pei" }

	test("names the fields that now say something else than the form", () => {
		expect([...newerFields(opened, latest, typed)]).toEqual(["minutes", "notes"])
	})

	test("rebase takes the newer values and keeps what was typed", () => {
		const rebased = rebase(typed, opened, latest)

		expect(rebased).toEqual({ ...draftOf(latest), notes: "mine", bedKey: "textured-pei" })
		expect([...newerFields(opened, latest, rebased)]).toEqual(["notes"])
		expect(correctionOf(latest, rebased, true)).toEqual({
			notes: "mine",
			bedKey: "textured-pei",
		})
	})
})

describe("the grams of a print on two spools", () => {
	test("add up without float noise", () => {
		expect(
			totalGrams([
				{ row: "a", spoolId: "spool-a", grams: "20.1" },
				{ row: "b", spoolId: "spool-b", grams: "17,9" },
				{ row: "c", spoolId: "", grams: "5" },
			]),
		).toBe(38)
	})
})
