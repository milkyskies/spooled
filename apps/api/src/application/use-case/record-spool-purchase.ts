import { DateTime, Effect, Option, Schema } from "effect"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import { type Spool, SpoolId } from "../../domain/models/spool"
import {
	CalendarDate,
	FilamentKey,
	Grams,
	Name,
	PositiveGrams,
	Yen,
} from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { getFilamentByKey } from "./get-filament-by-key"

export const RecordSpoolPurchaseInput = Schema.Struct({
	filamentKey: FilamentKey,
	shop: Name.annotate({ description: "Where the spool was bought, such as Amazon." }),
	purchasedOn: CalendarDate.annotate({ description: "Purchase date, YYYY-MM-DD." }),
	priceYen: Yen.annotate({ description: "Price paid for this one spool, in whole yen." }),
	netGrams: PositiveGrams.annotate({
		description: "Filament weight of the new spool in grams, such as 1000.",
	}),
	notes: Schema.OptionFromOptionalNullOr(Schema.String),
})
export type RecordSpoolPurchaseInput = typeof RecordSpoolPurchaseInput.Type

export const recordSpoolPurchase = (
	input: RecordSpoolPurchaseInput,
): Effect.Effect<
	Spool,
	DbError | FilamentNotFound,
	FilamentRepository | SpoolRepository | IdGenerator
> =>
	Effect.gen(function* () {
		const filament = yield* getFilamentByKey(input.filamentKey)
		const spools = yield* SpoolRepository
		const ids = yield* IdGenerator
		const id = SpoolId.make(yield* ids.nextId())
		const actor = yield* CurrentActor

		return yield* spools.insert(
			{
				id,
				filamentId: filament.id,
				shop: input.shop,
				purchasedOn: input.purchasedOn,
				priceYen: input.priceYen,
				netGrams: input.netGrams,
				status: "sealed",
				notes: input.notes,
			},
			{
				kind: "bought",
				grams: Grams.make(input.netGrams),
				at: DateTime.toDateUtc(yield* DateTime.now),
				actor: actor.name,
				reason: Option.none(),
				printJobId: Option.none(),
			},
		)
	}).pipe(
		Effect.withSpan("recordSpoolPurchase", {
			attributes: { "filament.key": input.filamentKey },
		}),
	)
