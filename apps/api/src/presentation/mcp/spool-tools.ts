import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import {
	CorrectSpoolPurchaseInput,
	previewSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { ListSpoolsInput, listSpools } from "../../application/use-case/list-spools"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { NetGramsBelowRemaining } from "../../domain/models/net-grams-below-remaining"
import { ListedSpool, Spool } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { PurchaseEffect } from "../../domain/models/spool-purchase"
import { SpoolPurchaseChanged } from "../../domain/models/spool-purchase-changed"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SpoolChargeRepository } from "../../domain/repositories/spool-charge-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordSpoolPurchaseTool = Tool.make("RecordSpoolPurchase", {
	description:
		"Record the purchase of one physical filament spool: which filament (by its key), the shop, the date, the price in yen and the grams on the new roll. The spool starts sealed and full. Call it once per spool, so two rolls in one order are two calls.",
	parameters: RecordSpoolPurchaseInput,
	success: Spool,
	failure: FilamentNotFound,
})

// MCP structuredContent must be an object, so a list result is wrapped in a single-key struct.
const ListSpoolsTool = Tool.make("ListSpools", {
	description:
		"Read the physical filament spools the business has bought, newest purchase first, with each spool's id, filament key, price, remaining grams and status (sealed, open, empty). Filter by status or filament key.",
	parameters: ListSpoolsInput,
	success: Schema.Struct({ spools: Schema.Array(ListedSpool) }),
	failure: FilamentNotFound,
}).annotate(Tool.Readonly, true)

const AdjustSpoolTool = Tool.make("AdjustSpool", {
	description:
		"Record a correction to one spool, found by its id from ListSpools: the remaining grams after weighing it, its status (sealed, open, empty) or its notes. Only the fields you pass change. A new remainingGrams counts as measured, so later corrections of earlier print jobs move it only by how much their grams change.",
	parameters: AdjustSpoolInput,
	success: Spool,
	failure: SpoolNotFound,
})

const purchaseFailures = Schema.Union([SpoolNotFound, SpoolPurchaseChanged, NetGramsBelowRemaining])

const PreviewSpoolPurchaseTool = Tool.make("PreviewSpoolPurchase", {
	description:
		"Say what correcting one spool's purchase would move, without saving, so the owner can be told: the prints that use the spool, the change in their cost, and the year reports that would change, naming a closed year. Pass in replaces the shop, purchase date, price in yen and net grams as ListSpools showed them, and only the fields to change besides. The tool never saves a correction: the owner does that in the app. Nothing is stored for costs, so a saved correction reaches every cost and report at once.",
	parameters: CorrectSpoolPurchaseInput,
	success: PurchaseEffect,
	failure: purchaseFailures,
}).annotate(Tool.Readonly, true)

export const SpoolsToolkit = Toolkit.make(
	RecordSpoolPurchaseTool,
	ListSpoolsTool,
	AdjustSpoolTool,
	PreviewSpoolPurchaseTool,
)

export const SpoolsToolHandlersLive = SpoolsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| FilamentRepository
			| PrintJobRepository
			| SpoolRepository
			| SpoolChargeRepository
			| Transactor
			| IdGenerator
		>()

		return {
			RecordSpoolPurchase: (input) =>
				recordSpoolPurchase(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListSpools: (input) =>
				listSpools(input).pipe(
					Effect.map((spools) => ({ spools })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			AdjustSpool: (input) =>
				adjustSpool(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			PreviewSpoolPurchase: (input) =>
				previewSpoolPurchase(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
