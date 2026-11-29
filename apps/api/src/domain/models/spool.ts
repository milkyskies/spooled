import { Schema } from "effect"
import { FilamentId } from "./filament"
import { CalendarDate, FilamentKey, Grams, Name, NetGrams, Yen } from "./values"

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
	netGrams: NetGrams,
	remainingGrams: Grams,
	status: SpoolStatus,
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class ListedSpool extends Spool.extend<ListedSpool>("ListedSpool")({
	filamentKey: FilamentKey,
}) {}
