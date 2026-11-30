import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { GetProductCostInput, getProductCost } from "../../application/use-case/get-product-cost"
import { getSettings } from "../../application/use-case/get-settings"
import { UpdateSettingsInput, updateSettings } from "../../application/use-case/update-settings"
import { ProductCost } from "../../domain/models/product-cost"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { Settings } from "../../domain/models/settings"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"

const GetProductCostTool = Tool.make("GetProductCost", {
	description:
		"Read what one finished item of a product has cost to print for sale, by SKU: itemsProduced, directCostYen (the product's share of the successful stock jobs that made it, by quantity), failureShareYen (its share of failed and cancelled stock jobs of its design) and unitCostYen, which is null when no items were produced. Personal, gift and test prints are left out. Costs are filament plus electricity. Limit by job start time: startedFrom is included and startedBefore is excluded. Omit both for all time.",
	parameters: GetProductCostInput,
	success: ProductCost,
	failure: ProductNotFound,
}).annotate(Tool.Readonly, true)

const GetSettingsTool = Tool.make("GetSettings", {
	description:
		"Read the settings used to price electricity: printerWatts and electricityYenPerKwh. A setting that was never changed shows its default.",
	success: Settings,
}).annotate(Tool.Readonly, true)

const UpdateSettingsTool = Tool.make("UpdateSettings", {
	description:
		"Change the settings used to price electricity. Only the fields you pass change. Costs are worked out when read, so a change also reprices every job already recorded.",
	parameters: UpdateSettingsInput,
	success: Settings,
})

export const CostToolkit = Toolkit.make(GetProductCostTool, GetSettingsTool, UpdateSettingsTool)

export const CostToolHandlersLive = CostToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			ProductRepository | PrintJobRepository | SettingRepository
		>()

		return {
			GetProductCost: (input) =>
				getProductCost(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetSettings: () => getSettings({}).pipe(Effect.provide(services), Effect.orDie),
			UpdateSettings: (input) =>
				updateSettings(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
