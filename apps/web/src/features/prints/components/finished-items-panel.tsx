import { Panel } from "@/features/shared/components/panel"
import type { FinishedItem } from "@/models/print-job"
import type { Product } from "@/models/product"

interface FinishedItemsPanelProps {
	items: ReadonlyArray<FinishedItem>
	products: ReadonlyArray<Product>
}

export function FinishedItemsPanel(props: FinishedItemsPanelProps) {
	return (
		<Panel title="Finished items">
			{props.items.length === 0 ? (
				<p className="text-sm text-muted-foreground">None</p>
			) : (
				<ul className="divide-y tile px-3 py-1">
					{props.items.map((item) => (
						<li
							key={item.productSku}
							className="flex items-baseline justify-between gap-3 py-2 text-sm"
						>
							<span className="min-w-0 wrap-anywhere">
								{props.products.find((product) => product.sku === item.productSku)?.title ??
									item.productSku}
							</span>
							<span className="font-medium">{item.quantity}</span>
						</li>
					))}
				</ul>
			)}
		</Panel>
	)
}
