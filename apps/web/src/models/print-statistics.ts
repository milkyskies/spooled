import { Data } from "effect"
import type {
	ApartTotalsEncoded,
	PrintStatisticsEncoded,
	RunTotalsEncoded,
} from "@/services/api/_generated/spooled"

export type ApartKind = ApartTotalsEncoded["kind"]

export class RunTotals extends Data.Class<{
	readonly runs: number
	readonly completed: number
	readonly failed: number
	readonly cancelled: number
	readonly successRatePercent: number | undefined
	readonly minutes: number
	readonly grams: number
	readonly runsWithoutMinutes: number
	readonly runsWithoutGrams: number
}> {
	static fromApi(dto: RunTotalsEncoded): RunTotals {
		return new RunTotals({
			...dto,
			successRatePercent: dto.successRatePercent ?? undefined,
		})
	}
}

export class PrintStatistics extends Data.Class<{
	readonly stock: RunTotals
	readonly apart: ReadonlyArray<{ readonly kind: ApartKind; readonly totals: RunTotals }>
	readonly months: ReadonlyArray<{ readonly month: string; readonly totals: RunTotals }>
	readonly designs: ReadonlyArray<{
		readonly designSlug: string | undefined
		readonly totals: RunTotals
	}>
	readonly filaments: ReadonlyArray<{
		readonly filamentKey: string
		readonly grams: number
		readonly runs: number
	}>
}> {
	static fromApi(dto: PrintStatisticsEncoded): PrintStatistics {
		return new PrintStatistics({
			stock: RunTotals.fromApi(dto.stock),
			apart: dto.apart.map((row) => ({ kind: row.kind, totals: RunTotals.fromApi(row.totals) })),
			months: dto.months.map((row) => ({
				month: row.month,
				totals: RunTotals.fromApi(row.totals),
			})),
			designs: dto.designs.map((row) => ({
				designSlug: row.designSlug ?? undefined,
				totals: RunTotals.fromApi(row.totals),
			})),
			filaments: dto.filaments,
		})
	}
}
