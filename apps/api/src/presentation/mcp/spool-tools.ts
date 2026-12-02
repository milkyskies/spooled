import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import {
	CorrectSpoolPurchaseInput,
	correctSpoolPurchase,
	previewSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { getReorderForecast } from "../../application/use-case/get-reorder-forecast"
import {
	ListSpoolChangesInput,
	listSpoolChanges,
} from "../../application/use-case/list-spool-changes"
import { ListSpoolsInput, listSpools } from "../../application/use-case/list-spools"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import {
	UpdateReorderSettingsChanges,
	updateReorderSettings,
} from "../../application/use-case/update-reorder-settings"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { NetGramsBelowRemaining } from "../../domain/models/net-grams-below-remaining"
import { ReorderForecast, ReorderSettings } from "../../domain/models/reorder"
import { ListedSpool, Spool } from "../../domain/models/spool"
import { SpoolChange } from "../../domain/models/spool-change"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { CorrectedSpoolPurchase, PurchaseEffect } from "../../domain/models/spool-purchase"
import { SpoolPurchaseChanged } from "../../domain/models/spool-purchase-changed"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { ReorderSettingsRepository } from "../../domain/repositories/reorder-settings-repository"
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
		'Read the physical filament spools the business has bought, newest purchase first, with each spool\'s id, filament key, price, remaining grams and status (sealed, open, empty). Filter by status or filament key, or search by words such as "white", "elegoo petg" or "slot 2": every word has to be found in the spool\'s filament name, key, brand, material, colour word, shop, notes or slot name.',
	parameters: ListSpoolsInput,
	success: Schema.Struct({ spools: Schema.Array(ListedSpool) }),
	failure: FilamentNotFound,
}).annotate(Tool.Readonly, true)

const GetReorderForecastTool = Tool.make("GetReorderForecast", {
	description:
		"Say which filaments to buy and when. Each row has the filament, the grams on the shelf (every spool that is not empty), the grams used per day over the last ninety days, the days left, the Japan date to reorder by, the grams the queued runs need and how many of those the stock does not cover, and a state: outSoon, low, ok or noForecast. A suggestion only: nothing is ordered. Filaments the owner stopped watching are listed apart.",
	success: ReorderForecast,
}).annotate(Tool.Readonly, true)

const UpdateReorderSettingsTool = Tool.make("UpdateReorderSettings", {
	description:
		"Change the delivery days and the margin days the forecast uses, or stop or start watching filaments by key. Only the fields you pass change. Nothing is ordered.",
	parameters: UpdateReorderSettingsChanges,
	success: ReorderSettings,
}).annotate(Tool.Readonly, false)

const AdjustSpoolTool = Tool.make("AdjustSpool", {
	description:
		"Record a correction to one spool, found by its id from ListSpools: the remaining grams, its status (sealed, open, empty) or its notes. Only the fields you pass change. A new remainingGrams adds one row to the spool's list: pass weighed true when it was read from a scale, and a reason when there is one. It counts as measured, so later corrections of earlier print jobs move it only by how much their grams change.",
	parameters: AdjustSpoolInput,
	success: Spool,
	failure: SpoolNotFound,
})

const ListSpoolChangesTool = Tool.make("ListSpoolChanges", {
	description:
		"Read one spool's list of grams changes, newest first: opening, bought, imported, printed, printCorrected, weighed or adjusted, each with the grams gained (negative for lost), the grams left after it, when it happened, who saved it, a reason and the print when there is one. The grams left on the spool are the sum of the list.",
	parameters: ListSpoolChangesInput,
	success: Schema.Struct({ changes: Schema.Array(SpoolChange) }),
	failure: SpoolNotFound,
}).annotate(Tool.Readonly, true)

const purchaseFailures = Schema.Union([SpoolNotFound, SpoolPurchaseChanged, NetGramsBelowRemaining])

const PreviewSpoolPurchaseTool = Tool.make("PreviewSpoolPurchase", {
	description:
		"Say what correcting one spool's purchase would move, without saving, so the owner can be told: the prints that use the spool, the change in their cost, and the year reports that would change, naming a closed year. Pass in replaces the shop, purchase date, price in yen and net grams as ListSpools showed them, and only the fields to change besides. The tool never saves: call CorrectSpoolPurchase to save the correction once the owner has seen what it moves.",
	parameters: CorrectSpoolPurchaseInput,
	success: PurchaseEffect,
	failure: purchaseFailures,
}).annotate(Tool.Readonly, true)

const CorrectSpoolPurchaseTool = Tool.make("CorrectSpoolPurchase", {
	description:
		"Save a correction to one spool's purchase: its shop, purchase date, price in yen or net grams, found by its id from ListSpools. Pass in replaces the four facts as ListSpools showed them, and only the fields to change besides. When the spool's purchase differs from replaces, nothing is saved and you read the spool again. Nothing is stored for costs, so a saved correction reaches every cost and report at once, closed years included: call PreviewSpoolPurchase first to see what it moves. Returns the corrected spool and the same effect the preview gives.",
	parameters: CorrectSpoolPurchaseInput,
	success: CorrectedSpoolPurchase,
	failure: purchaseFailures,
})

export const SpoolsToolkit = Toolkit.make(
	RecordSpoolPurchaseTool,
	ListSpoolsTool,
	GetReorderForecastTool,
	UpdateReorderSettingsTool,
	AdjustSpoolTool,
	ListSpoolChangesTool,
	PreviewSpoolPurchaseTool,
	CorrectSpoolPurchaseTool,
)

export const SpoolsToolHandlersLive = SpoolsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| FilamentRepository
			| PlateRepository
			| PrinterSlotRepository
			| PrintJobRepository
			| QueueRepository
			| ReorderSettingsRepository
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
			GetReorderForecast: () =>
				getReorderForecast.pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateReorderSettings: (input) =>
				updateReorderSettings(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListSpoolChanges: (input) =>
				listSpoolChanges(input).pipe(
					Effect.map((changes) => ({ changes })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			AdjustSpool: (input) =>
				adjustSpool(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			CorrectSpoolPurchase: (input) =>
				correctSpoolPurchase(input).pipe(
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
