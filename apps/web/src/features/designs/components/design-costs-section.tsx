import { useSuspenseQuery } from "@tanstack/react-query"
import { PlateList } from "@/features/designs/components/plate-list"
import { PrintHistory } from "@/features/designs/components/print-history"
import { PrintSpend } from "@/features/designs/components/print-spend"
import { ProductList } from "@/features/designs/components/product-list"
import { useFilamentName } from "@/features/designs/use-filament-name"
import { getDesignCostsQueryOptions } from "@/services/api/design/get-design-costs-query-options"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"

interface DesignCostsSectionProps {
	slug: string
}

export function DesignCostsSection(props: DesignCostsSectionProps) {
	const { data: costs } = useSuspenseQuery(getDesignCostsQueryOptions(props.slug))
	const { data: filaments } = useSuspenseQuery(getFilamentsQueryOptions())
	const filamentName = useFilamentName()

	return (
		<div className="flex flex-col gap-8">
			<PlateList
				designSlug={props.slug}
				costs={costs}
				filaments={filaments}
				filamentName={filamentName}
			/>
			{costs.products.length > 0 && (
				<ProductList products={costs.products} filamentName={filamentName} />
			)}
			<PrintSpend costs={costs} />
			<PrintHistory designSlug={props.slug} />
		</div>
	)
}
