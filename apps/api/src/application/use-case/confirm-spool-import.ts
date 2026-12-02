import { DateTime, Effect, Option, Schema } from "effect"
import { SpoolId } from "../../domain/models/spool"
import { type SpoolFileInvalid, SpoolImportResult } from "../../domain/models/spool-file"
import { Grams } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CurrentActor } from "../../domain/services/current-actor"
import { IdGenerator } from "../../domain/services/id-generator"
import { planSpoolImport } from "./plan-spool-import"

export const ConfirmSpoolImportInput = Schema.Struct({
	csv: Schema.String.annotate({
		description:
			"The same text that was previewed. It is read again, so rows recorded meanwhile are skipped.",
	}),
	skipLines: Schema.Array(Schema.Int).annotate({
		description: "Lines of the file that the owner chose not to add, such as a possible duplicate.",
	}),
})
export type ConfirmSpoolImportInput = typeof ConfirmSpoolImportInput.Type

// The file is planned again inside the transaction, so a spool recorded after the preview is skipped, and a failed write adds nothing.
export const confirmSpoolImport = (
	input: ConfirmSpoolImportInput,
): Effect.Effect<
	SpoolImportResult,
	DbError | SpoolFileInvalid,
	FilamentRepository | IdGenerator | SpoolRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(
			Effect.gen(function* () {
				const plan = yield* planSpoolImport(input.csv)
				const spools = yield* SpoolRepository
				const ids = yield* IdGenerator
				const actor = yield* CurrentActor
				const at = DateTime.toDateUtc(yield* DateTime.now)
				const chosen = plan.additions.filter((addition) => !input.skipLines.includes(addition.line))

				for (const { spool } of chosen) {
					const id = Option.isSome(spool.id) ? spool.id.value : SpoolId.make(yield* ids.nextId())

					yield* spools.insert(
						{
							id,
							filamentId: spool.filamentId,
							shop: spool.shop,
							purchasedOn: spool.purchasedOn,
							priceYen: spool.priceYen,
							netGrams: spool.netGrams,
							status: Option.getOrElse(spool.status, () => "sealed" as const),
							notes: spool.notes,
						},
						{
							kind: "imported",
							grams: Option.getOrElse(spool.remainingGrams, () => Grams.make(spool.netGrams)),
							at,
							actor: actor.name,
							reason: Option.none(),
							printJobId: Option.none(),
						},
					)
				}

				return new SpoolImportResult({ added: chosen.length })
			}),
		)
	}).pipe(Effect.withSpan("confirmSpoolImport"))
