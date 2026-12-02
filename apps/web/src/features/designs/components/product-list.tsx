import { ListingSlip } from "@/features/designs/components/listing-slip"
import { RenameProduct } from "@/features/designs/components/rename-product"
import { estimateWording, type FilamentName } from "@/features/designs/cost-wording"
import { CostLine } from "@/features/shared/components/cost-line"
import { Panel } from "@/features/shared/components/panel"
import { formatYen } from "@/lib/format"
import type { ProductCosts } from "@/models/design-costs"

interface ProductListProps {
	products: ReadonlyArray<ProductCosts>
	filamentName: FilamentName
}

interface ProductSheetProps {
	product: ProductCosts
	filamentName: FilamentName
}

const actualWording = (product: ProductCosts) => {
	if (product.actualUnitCostYen !== undefined) {
		return {
			value: formatYen(product.actualUnitCostYen),
			note: `Over ${product.itemsProduced} finished ${product.itemsProduced === 1 ? "item" : "items"}`,
		}
	}

	if (product.itemsProduced === 0) return { value: "None finished yet", note: undefined }

	return { value: "Unknown", note: "A print misses its records" }
}

function ProductSheet(props: ProductSheetProps) {
	const product = props.product
	const estimate = estimateWording(product.estimatedUnitCost, props.filamentName)
	const actual = actualWording(product)

	return (
		<li className="grid items-start gap-x-8 gap-y-3 tile px-3 py-2 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<div className="min-w-0">
				<h3 className="type-title wrap-anywhere">{product.name}</h3>
				<p className="text-xs text-muted-foreground wrap-anywhere">
					{product.sku}
					{!product.active && ", retired"}
				</p>
				<RenameProduct key={product.sku} product={product} />
				<dl>
					<CostLine label="Stock" value={product.stock.toString()} />
					<CostLine label="Estimated each" value={estimate.value} note={estimate.note} />
					<CostLine label="Actual each" value={actual.value} note={actual.note} />
				</dl>
			</div>
			{product.listings.length === 0 ? (
				<p className="text-sm text-muted-foreground">Not listed anywhere.</p>
			) : (
				<ul className="grid gap-4 xl:grid-cols-2">
					{product.listings.map((listing) => (
						<ListingSlip key={listing.listingId} listing={listing} />
					))}
				</ul>
			)}
		</li>
	)
}

export function ProductList(props: ProductListProps) {
	return (
		<Panel title="Products" aside="Shipping is not included in what left.">
			<ul className="flex flex-col gap-4">
				{props.products.map((product) => (
					<ProductSheet key={product.sku} product={product} filamentName={props.filamentName} />
				))}
			</ul>
		</Panel>
	)
}
