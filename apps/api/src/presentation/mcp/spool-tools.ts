import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import { ListSpoolsInput, listSpools } from "../../application/use-case/list-spools"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { ListedSpool, Spool } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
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

export const SpoolsToolkit = Toolkit.make(RecordSpoolPurchaseTool, ListSpoolsTool, AdjustSpoolTool)

export const SpoolsToolHandlersLive = SpoolsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FilamentRepository | SpoolRepository | SpoolChargeRepository | Transactor | IdGenerator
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
		}
	}),
)
