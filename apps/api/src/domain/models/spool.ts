import { Effect, Option, Schema } from "effect"
import { FilamentId } from "./filament"
import { CalendarDate, FilamentKey, Grams, Name, PositiveGrams, Yen } from "./values"

export const SpoolId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("SpoolId"))
export type SpoolId = typeof SpoolId.Type

export const SpoolStatus = Schema.Literals(["sealed", "open", "empty"])
export type SpoolStatus = typeof SpoolStatus.Type

export class Spool extends Schema.Class<Spool>("Spool")({
	id: SpoolId,
	filamentId: FilamentId,
	shop: Name,
	purchasedOn: CalendarDate,
	priceYen: Yen,
	netGrams: PositiveGrams,
	remainingGrams: Grams,
	status: SpoolStatus,
	notes: Schema.OptionFromNullOr(Schema.String),
	// The Japan date of the last drying cycle seen with this spool in the AMS. None when none was seen.
	lastDriedOn: Schema.OptionFromNullOr(CalendarDate).pipe(
		Schema.withConstructorDefault(Effect.succeed(Option.none())),
	),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {
	// A job that uses more than is recorded still counts, because the real spool was evidently heavier. The remainder stops at zero.
	consume(grams: number): { readonly remainingGrams: Grams; readonly status: SpoolStatus } {
		const left = Math.max(0, this.remainingGrams - grams)

		return {
			remainingGrams: Grams.make(Math.round(left * 100) / 100),
			status: this.status === "sealed" ? "open" : this.status,
		}
	}
}

export class ListedSpool extends Spool.extend<ListedSpool>("ListedSpool")({
	filamentKey: FilamentKey,
}) {}
