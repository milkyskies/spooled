import { DateTime, Effect, Option, Schema } from "effect"
import { NetGramsBelowRemaining } from "../../domain/models/net-grams-below-remaining"
import type { Spool } from "../../domain/models/spool"
import { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import {
	type CorrectedSpoolPurchase,
	type PurchaseEffect,
	PurchaseFacts,
} from "../../domain/models/spool-purchase"
import { SpoolPurchaseChanged } from "../../domain/models/spool-purchase-changed"
import { CalendarDate, Name, PositiveGrams, Yen } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { japanDate } from "../../domain/services/japan-date"
import { purchaseEffect } from "../../domain/services/purchase-effect"

export const CorrectSpoolPurchaseChanges = Schema.Struct({
	replaces: PurchaseFacts.annotate({
		description:
			"The shop, purchase date, price and net grams as the caller read them. A spool whose purchase differs now is left alone, so a correction never overwrites a newer one.",
	}),
	shop: Schema.optionalKey(Name),
	purchasedOn: Schema.optionalKey(
		CalendarDate.annotate({ description: "Purchase date, YYYY-MM-DD." }),
	),
	priceYen: Schema.optionalKey(
		Yen.annotate({ description: "Price paid for this one spool, in whole yen." }),
	),
	netGrams: Schema.optionalKey(
		PositiveGrams.annotate({
			description:
				"Filament weight of the spool when new, such as 1000. The cost of every print on the spool follows its price per gram.",
		}),
	),
})
export type CorrectSpoolPurchaseChanges = typeof CorrectSpoolPurchaseChanges.Type

export const CorrectSpoolPurchaseInput = Schema.Struct({
	id: SpoolId,
	...CorrectSpoolPurchaseChanges.fields,
})
export type CorrectSpoolPurchaseInput = typeof CorrectSpoolPurchaseInput.Type

const purchaseOf = (spool: Spool): PurchaseFacts => ({
	shop: spool.shop,
	purchasedOn: spool.purchasedOn,
	priceYen: spool.priceYen,
	netGrams: spool.netGrams,
})

const sameFacts = (a: PurchaseFacts, b: PurchaseFacts) =>
	a.shop === b.shop &&
	a.purchasedOn === b.purchasedOn &&
	a.priceYen === b.priceYen &&
	a.netGrams === b.netGrams

const corrected = (input: CorrectSpoolPurchaseInput): PurchaseFacts => ({
	shop: input.shop ?? input.replaces.shop,
	purchasedOn: input.purchasedOn ?? input.replaces.purchasedOn,
	priceYen: input.priceYen ?? input.replaces.priceYen,
	netGrams: input.netGrams ?? input.replaces.netGrams,
})

// Checks the stored spool against what the caller saw and what the correction allows, then says what it would move.
const plan = (input: CorrectSpoolPurchaseInput, spool: Spool) =>
	Effect.gen(function* () {
		const before = purchaseOf(spool)
		const after = corrected(input)

		// A repeated tap finds the spool already as asked, which is not a conflict.
		if (!sameFacts(before, after) && !sameFacts(before, input.replaces)) {
			return yield* new SpoolPurchaseChanged({ id: spool.id, current: before })
		}

		// A weighed spool can read above its net grams, so only a change to the net grams is checked against them.
		if (after.netGrams !== before.netGrams && after.netGrams < spool.remainingGrams) {
			return yield* new NetGramsBelowRemaining({
				netGrams: after.netGrams,
				remainingGrams: spool.remainingGrams,
			})
		}

		const jobs = yield* (yield* PrintJobRepository).findAll({})
		const today = japanDate(DateTime.toDateUtc(yield* DateTime.now))

		return {
			before,
			after,
			effect: purchaseEffect({
				spoolId: spool.id,
				before,
				after,
				jobs: jobs.map((job) => job.filaments),
				today,
			}),
		}
	})

export const previewSpoolPurchase = (
	input: CorrectSpoolPurchaseInput,
): Effect.Effect<
	PurchaseEffect,
	DbError | SpoolNotFound | SpoolPurchaseChanged | NetGramsBelowRemaining,
	PrintJobRepository | SpoolRepository
> =>
	Effect.gen(function* () {
		const spool = yield* (yield* SpoolRepository).findById(input.id)

		if (Option.isNone(spool)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		return (yield* plan(input, spool.value)).effect
	}).pipe(Effect.withSpan("previewSpoolPurchase", { attributes: { "spool.id": input.id } }))

const correct = (input: CorrectSpoolPurchaseInput) =>
	Effect.gen(function* () {
		const spools = yield* SpoolRepository
		const locked = yield* spools.findForUpdate(input.id)

		if (Option.isNone(locked)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		const { before, after, effect } = yield* plan(input, locked.value)

		if (sameFacts(before, after)) {
			return { spool: locked.value, effect }
		}

		const updated = yield* spools.update(input.id, after)

		if (Option.isNone(updated)) {
			return yield* new SpoolNotFound({ id: input.id })
		}

		return { spool: updated.value, effect }
	})

// The update changes the one stored price, and no cost is stored anywhere, so every report reads the corrected price from the next read on.
export const correctSpoolPurchase = (
	input: CorrectSpoolPurchaseInput,
): Effect.Effect<
	CorrectedSpoolPurchase,
	DbError | SpoolNotFound | SpoolPurchaseChanged | NetGramsBelowRemaining,
	PrintJobRepository | SpoolRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(correct(input))
	}).pipe(Effect.withSpan("correctSpoolPurchase", { attributes: { "spool.id": input.id } }))
