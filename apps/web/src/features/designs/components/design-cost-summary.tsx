import {
	designEstimate,
	type FilamentName,
	priceWording,
	spentWording,
} from "@/features/designs/cost-wording"
import { stockCount } from "@/features/designs/design-rows"
import { CostLine } from "@/features/shared/components/cost-line"
import type { DesignCosts } from "@/models/design-costs"

interface DesignCostSummaryProps {
	costs: DesignCosts
	filamentName: FilamentName
}

export function DesignCostSummary(props: DesignCostSummaryProps) {
	const estimate = designEstimate(props.costs, props.filamentName)
	const spent = spentWording(props.costs)
	const products = props.costs.activeProducts
	const stock = stockCount(props.costs)

	return (
		<dl>
			<CostLine label="Estimate" value={estimate.value} note={estimate.note} />
			<CostLine label="Spent" value={spent.value} note={spent.note} />
			{products.length > 0 && <CostLine label="Price" value={priceWording(products)} />}
			{stock !== undefined && <CostLine label="Stock" value={stock.toString()} />}
		</dl>
	)
}
