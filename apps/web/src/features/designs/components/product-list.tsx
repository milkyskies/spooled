import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { AddProduct } from "@/features/products/components/add-product"
import { lowestPrice } from "@/features/products/product-rows"
import { Panel } from "@/features/shared/components/panel"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ProductCosts } from "@/models/design-costs"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"

interface ProductListProps {
	designSlug: string
	products: ReadonlyArray<ProductCosts>
}

interface ProductLineProps {
	product: ProductCosts
	title: string
}

const priceText = (product: ProductCosts) => {
	const price = lowestPrice(product)

	if (price === undefined) return "Not listed"

	return price.live ? `from ${formatYen(price.yen)}` : `${formatYen(price.yen)}, not live`
}

// One line per product, which opens the product on the Products page with its price breakdown.
function ProductLine(props: ProductLineProps) {
	const { product } = props

	return (
		<li className="border-b last:border-b-0">
			<Link
				to="/products"
				search={{ product: product.productId }}
				className="flex min-h-11 items-center gap-3 py-1 hover:bg-muted"
			>
				<span className="min-w-0 flex-1">
					<span
						className={cn(
							"block truncate text-sm font-medium",
							!product.active && "text-muted-foreground",
						)}
					>
						{props.title}
					</span>
					<span className="block truncate text-xs text-muted-foreground">
						{product.sku}
						{!product.active && " · retired"}
					</span>
				</span>
				<span className="flex shrink-0 flex-col items-end text-sm tabular-nums">
					<span className="whitespace-nowrap">{product.stock} in stock</span>
					<span className="text-xs whitespace-nowrap text-muted-foreground">
						{priceText(product)}
					</span>
				</span>
				<ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
			</Link>
		</li>
	)
}

export function ProductList(props: ProductListProps) {
	const { data: products } = useSuspenseQuery(getProductsQueryOptions())

	const titleOf = (product: ProductCosts) =>
		products.find((entry) => entry.id === product.productId)?.title ?? product.name

	return (
		<Panel title="Products">
			{props.products.length === 0 ? (
				<p className="text-sm text-muted-foreground">No products yet.</p>
			) : (
				<ul className="flex flex-col">
					{props.products.map((product) => (
						<ProductLine key={product.productId} product={product} title={titleOf(product)} />
					))}
				</ul>
			)}
			<AddProduct designSlug={props.designSlug} />
		</Panel>
	)
}
