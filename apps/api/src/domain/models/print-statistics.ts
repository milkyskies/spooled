import { Schema } from "effect"
import { FilamentKey, Slug } from "./values"

const count = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

// What a set of recorded prints adds up to. A print with no recorded minutes or grams adds nothing to them and is counted apart, so the totals are at least what they show.
export class RunTotals extends Schema.Class<RunTotals>("RunTotals")({
	runs: count,
	completed: count,
	failed: count,
	// Cancelled runs stay out of the rate, because stopping a print on purpose says nothing about the printer.
	cancelled: count,
	successRatePercent: Schema.OptionFromNullOr(Schema.Finite).annotate({
		description:
			"Completed runs divided by completed plus failed, in percent with one decimal. Null when no run completed or failed, never 0.",
	}),
	minutes: count,
	grams: Schema.Finite,
	runsWithoutMinutes: count,
	runsWithoutGrams: count,
}) {}

export const ApartKind = Schema.Literals(["review", "test", "personal", "gift"]).annotate({
	description:
		"Why a group of prints is kept out of the stock numbers. review: the print is flagged for review, whatever its purpose. test, personal and gift: its purpose.",
})
export type ApartKind = typeof ApartKind.Type

export class ApartTotals extends Schema.Class<ApartTotals>("ApartTotals")({
	kind: ApartKind,
	totals: RunTotals,
}) {}

export class MonthTotals extends Schema.Class<MonthTotals>("MonthTotals")({
	month: Schema.String.annotate({ description: "A month in Japan, such as 2026-11." }),
	totals: RunTotals,
}) {}

export class DesignTotals extends Schema.Class<DesignTotals>("DesignTotals")({
	designSlug: Schema.OptionFromNullOr(Slug),
	totals: RunTotals,
}) {}

export class FilamentGrams extends Schema.Class<FilamentGrams>("FilamentGrams")({
	filamentKey: FilamentKey,
	grams: Schema.Finite,
	runs: count,
}) {}

export class PrintStatistics extends Schema.Class<PrintStatistics>("PrintStatistics")({
	stock: RunTotals.annotate({
		description:
			"Stock prints that are not flagged for review. The months, designs and filaments below count only these.",
	}),
	apart: Schema.Array(ApartTotals).annotate({
		description:
			"Every other recorded print, kept apart and never mixed into stock. Only kinds that have a print are listed.",
	}),
	months: Schema.Array(MonthTotals),
	designs: Schema.Array(DesignTotals),
	filaments: Schema.Array(FilamentGrams),
}) {}
