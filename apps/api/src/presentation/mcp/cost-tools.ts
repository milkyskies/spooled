import { Effect } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { GetDesignCostsInput, getDesignCosts } from "../../application/use-case/get-design-costs"
import { GetProductCostInput, getProductCost } from "../../application/use-case/get-product-cost"
import { getSettings } from "../../application/use-case/get-settings"
import type { DesignCostRepositories } from "../../application/use-case/read-design-cost-books"
import { UpdateSettingsInput, updateSettings } from "../../application/use-case/update-settings"
import { DesignCosts } from "../../domain/models/design-costs"
import { Failure } from "../../domain/models/failure"
import { ProductCostBreakdown } from "../../domain/models/product-cost"
import { Settings } from "../../domain/models/settings"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import { answerTool } from "./tool-failure"

const GetProductCostTool = Tool.make("GetProductCost", {
	description:
		"Read what one finished item of a product has cost to print for sale, by SKU: itemsProduced, directCostYen (the product's share of the successful stock jobs that made it, by quantity), failureShareYen (its share of failed and cancelled stock jobs of its design) and unitCostYen, which is null when no items were produced. Personal, gift and test prints are left out. Costs are filament plus electricity. madeOf shows what each filament (with its grams in one item), the electricity and the failures add to unitCostYen, and their yen add up to it. boughtWith lists the parts and packaging set for the product at today's prices, and totalYen is unitCostYen plus all of them, null while no item was produced. Limit by job start time: startedFrom is included and startedBefore is excluded. Omit both for all time.",
	parameters: GetProductCostInput,
	success: ProductCostBreakdown,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetDesignCostsTool = Tool.make("GetDesignCosts", {
	description:
		"Read what a design costs, by slug. plates: the estimated cost of one run of each plate, from the slicer's grams at the price of each filament's most recently purchased spool, plus electricity. allPlatesOnce: one run of every plate. products: stock, the estimated and actual unit cost, and for each listing the price, platform fee, packaging, unit cost and leftYen, which leaves shipping out. spentYen and spentByPurpose: every print of the design so far, lost ones included. A null cost is unknown, never free, and gaps says what is missing: no_plates, no_filaments, filament_never_bought (neverBought names the keys), fee_rule, packaging or unit_cost. printsMissingRecords counts prints with no recorded filament or minutes, so what was really spent is higher.",
	parameters: GetDesignCostsInput,
	success: DesignCosts,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetSettingsTool = Tool.make("GetSettings", {
	description:
		"Read the settings: printerWatts and electricityYenPerKwh, which price electricity, and the owner's hours (hoursStart and hoursEnd, in Japan time) and plateGapMinutes, which plan the queue. A setting that was never changed shows its default.",
	success: Settings,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const UpdateSettingsTool = Tool.make("UpdateSettings", {
	description:
		"Change the settings. Only the fields you pass change. printerWatts and electricityYenPerKwh price electricity, and costs are worked out when read, so a change also reprices every job already recorded. hoursStart, hoursEnd and plateGapMinutes are the owner's hours and the minutes to clear a plate, and the queue plans every start inside those hours. Change them only when the owner says so.",
	parameters: UpdateSettingsInput,
	success: Settings,
	failure: Failure,
})

export const CostToolkit = Toolkit.make(
	GetProductCostTool,
	GetDesignCostsTool,
	GetSettingsTool,
	UpdateSettingsTool,
)

export const CostToolHandlersLive = CostToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<DesignRepository | DesignCostRepositories>()

		return {
			GetProductCost: (input) => getProductCost(input).pipe(answerTool(services)),
			GetDesignCosts: (input) => getDesignCosts(input).pipe(answerTool(services)),
			GetSettings: () => getSettings({}).pipe(answerTool(services)),
			UpdateSettings: (input) => updateSettings(input).pipe(answerTool(services)),
		}
	}),
)
