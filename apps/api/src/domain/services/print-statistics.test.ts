import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { PrintOutcome, PrintPurpose } from "../models/print-job"
import { SpoolId } from "../models/spool"
import { FilamentKey, PositiveGrams, Slug, Yen } from "../models/values"
import { printStatistics } from "./print-statistics"

const usage = (grams: number, key = "pla-white") => ({
	spoolId: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b60"),
	filamentKey: FilamentKey.make(key),
	grams: PositiveGrams.make(grams),
	spoolPriceYen: Yen.make(3000),
	spoolNetGrams: PositiveGrams.make(1000),
})

const job = (
	outcome: PrintOutcome,
	startedAt: string,
	{
		purpose = "stock",
		needsReview = false,
		minutes = Option.some(60),
		design = Option.none<string>(),
		filaments = [usage(10)],
	}: {
		purpose?: PrintPurpose
		needsReview?: boolean
		minutes?: Option.Option<number>
		design?: Option.Option<string>
		filaments?: ReadonlyArray<ReturnType<typeof usage>>
	} = {},
) => ({
	outcome,
	purpose,
	needsReview,
	startedAt: new Date(startedAt),
	minutes,
	designSlug: Option.map(design, (slug) => Slug.make(slug)),
	filaments,
})

describe("printStatistics", () => {
	const jobs = [
		job("success", "2026-11-03T00:00:00Z", { design: Option.some("hotel") }),
		job("success", "2026-11-04T00:00:00Z", {
			design: Option.some("hotel"),
			filaments: [usage(20, "petg-black")],
		}),
		job("success", "2026-11-05T00:00:00Z"),
		job("failed", "2026-11-06T00:00:00Z", {
			design: Option.some("hotel"),
			minutes: Option.none(),
			filaments: [],
		}),
		job("cancelled", "2026-11-07T00:00:00Z"),
		job("success", "2026-11-08T00:00:00Z", { purpose: "personal" }),
		job("failed", "2026-11-09T00:00:00Z", { purpose: "gift" }),
		job("success", "2026-11-10T00:00:00Z", { purpose: "test" }),
		job("success", "2026-11-11T00:00:00Z", { needsReview: true }),
	]

	it("works the rate out by hand and leaves cancelled runs out of it", () => {
		// 3 completed and 1 failed of 5 stock runs, and 1 cancelled.
		expect(printStatistics(jobs, undefined).stock).toMatchObject({
			runs: 5,
			completed: 3,
			failed: 1,
			cancelled: 1,
			successRatePercent: Option.some(75),
			minutes: 240,
			grams: 50,
			runsWithoutMinutes: 1,
			runsWithoutGrams: 1,
		})
	})

	it("keeps flagged, test, personal and gift prints apart from stock", () => {
		const { apart } = printStatistics(jobs, undefined)

		expect(apart.map(({ kind, totals }) => [kind, totals.runs])).toEqual([
			["review", 1],
			["test", 1],
			["personal", 1],
			["gift", 1],
		])
	})

	it("breaks stock down by month, design and filament", () => {
		const stats = printStatistics(jobs, undefined)

		expect(stats.months.map(({ month, totals }) => [month, totals.runs])).toEqual([["2026-11", 5]])
		expect(stats.designs.map(({ designSlug, totals }) => [designSlug, totals.runs])).toEqual([
			[Option.some("hotel"), 3],
			[Option.none(), 2],
		])
		expect(
			stats.filaments.map(({ filamentKey, grams, runs }) => [filamentKey, grams, runs]),
		).toEqual([
			["pla-white", 30, 3],
			["petg-black", 20, 1],
		])
	})

	it("counts a run by the month it started in Japan", () => {
		const stats = printStatistics(
			[job("success", "2026-10-31T14:59:59Z"), job("success", "2026-10-31T15:00:00Z")],
			undefined,
		)

		expect(stats.months.map(({ month }) => month)).toEqual(["2026-11", "2026-10"])
	})

	it("counts one year when asked", () => {
		expect(
			printStatistics(
				[job("success", "2026-12-31T15:00:00Z"), job("success", "2026-06-01T00:00:00Z")],
				2026,
			).stock.runs,
		).toBe(1)
	})

	it("shows no rate when nothing completed or failed", () => {
		const stats = printStatistics([job("cancelled", "2026-11-03T00:00:00Z")], undefined)

		expect(stats.stock.successRatePercent).toEqual(Option.none())
		expect(stats.stock.cancelled).toBe(1)
		expect(printStatistics([], undefined).stock.successRatePercent).toEqual(Option.none())
	})
})
