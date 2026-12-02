import { Schema } from "effect"
import { CalendarDate, FilamentKey, Grams, Name } from "./values"

const Days = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 365 }))

export class ReorderSettings extends Schema.Class<ReorderSettings>("ReorderSettings")({
	deliveryDays: Days.annotate({ description: "Days a spool takes to arrive after it is ordered." }),
	marginDays: Days.annotate({
		description: "Days of use to keep on hand besides the delivery time.",
	}),
	unwatched: Schema.Array(FilamentKey).annotate({
		description:
			"Filaments the owner stopped watching. They stay off the forecast until switched back.",
	}),
}) {}

// Five days is a guess for Amazon Japan and fourteen is Bambuddy's default. Neither is measured.
export const defaultReorderSettings = new ReorderSettings({
	deliveryDays: 5,
	marginDays: 14,
	unwatched: [],
})

export const ReorderState = Schema.Literals(["outSoon", "low", "ok", "noForecast"]).annotate({
	description:
		"outSoon: the stock lasts no longer than the delivery. low: the stock is at or below the reorder point, or the queued runs need more than the stock. ok: neither. noForecast: fewer than two days of use in the window, so no rate.",
})
export type ReorderState = typeof ReorderState.Type

export class ReorderRow extends Schema.Class<ReorderRow>("ReorderRow")({
	filamentKey: FilamentKey,
	filamentName: Name,
	stockGrams: Grams.annotate({
		description:
			"Remaining grams of every spool of the filament that is not empty, sealed spools included.",
	}),
	gramsPerDay: Schema.OptionFromNullOr(Schema.Finite).annotate({
		description:
			"Grams used per day over the last ninety days by every recorded print of any outcome and purpose, counted from the first day of use inside the window. Null without a forecast.",
	}),
	daysLeft: Schema.OptionFromNullOr(Schema.Finite).annotate({
		description: "The stock divided by the rate.",
	}),
	reorderBy: Schema.OptionFromNullOr(CalendarDate).annotate({
		description:
			"The Japan date the stock reaches the reorder point, or today when it already has.",
	}),
	queueNeedGrams: Grams.annotate({
		description: "What the queued runs need of this filament, from the plates' estimates.",
	}),
	queueShortGrams: Grams.annotate({
		description: "How much of the queue's need the stock does not cover.",
	}),
	state: ReorderState,
}) {}

export class ReorderForecast extends Schema.Class<ReorderForecast>("ReorderForecast")({
	settings: ReorderSettings,
	rows: Schema.Array(ReorderRow).annotate({
		description:
			"The watched filaments that have stock and some use or queue need, most urgent first.",
	}),
	unwatched: Schema.Array(Schema.Struct({ filamentKey: FilamentKey, filamentName: Name })),
}) {}
