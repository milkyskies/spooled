import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react"
import type { ReactNode } from "react"
import { listingStatusLabels, platformLabels } from "@/features/designs/cost-wording"
import { useFilamentName } from "@/features/designs/use-filament-name"
import { PriceBreakdownView } from "@/features/products/components/price-breakdown-view"
import { RenameProduct } from "@/features/products/components/rename-product"
import { priceBreakdown } from "@/features/products/price-breakdown"
import {
	belowTarget,
	costEach,
	type ProductRow,
	shownListings,
} from "@/features/products/product-rows"
import { useProductRows } from "@/features/products/use-product-rows"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { buttonVariants } from "@/features/shared/ui/button"
import { formatDateOf, formatYen, yenOrUnknown } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { StockMovement, StockMovementReason } from "@/models/stock-movement"
import { getProductCostQueryOptions } from "@/services/api/product/get-product-cost-query-options"
import { getStockMovementsQueryOptions } from "@/services/api/stock/get-stock-movements-query-options"

interface ProductProps {
	row: ProductRow
}

interface SectionProps {
	title: string
	aside?: ReactNode
	children: ReactNode
}

interface ProductPageProps {
	id: string
}

interface ProductPanelProps extends ProductPageProps {
	onClose: () => void
}

const reasonLabels: Record<StockMovementReason, string> = {
	printed: "Printed",
	sold: "Sold",
	returned: "Returned",
	defect: "Defect",
	adjust: "Adjusted",
}

const shownMovements = 8

function Section(props: SectionProps) {
	return (
		<section className="flex flex-col gap-1 border-t px-3 py-3">
			<header className="flex items-baseline justify-between gap-3">
				<h3 className="text-sm font-medium">{props.title}</h3>
				{props.aside && <div className="text-xs text-muted-foreground">{props.aside}</div>}
			</header>
			{props.children}
		</section>
	)
}

function MovementRow(props: { movement: StockMovement }) {
	const { movement } = props
	const label = reasonLabels[movement.reason]

	return (
		<li className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b py-1 text-sm last:border-b-0">
			<time dateTime={movement.at.toISOString()} className="text-xs text-muted-foreground">
				{formatDateOf(movement.at)}
			</time>
			<span className="min-w-0 wrap-break-word">
				{movement.printJobId ? (
					<Link to="/prints/$id" params={{ id: movement.printJobId }} className="hover:underline">
						{label}
					</Link>
				) : (
					label
				)}
				{movement.notes && (
					<span className="text-xs text-muted-foreground"> · {movement.notes}</span>
				)}
			</span>
			<span
				className={cn(
					"text-right tabular-nums",
					movement.quantity < 0 ? "text-muted-foreground" : "font-medium",
				)}
			>
				{movement.quantity > 0 ? `+${movement.quantity}` : `−${Math.abs(movement.quantity)}`}
			</span>
		</li>
	)
}

function StockSection(props: ProductProps) {
	const { row } = props
	const { data: movements } = useSuspenseQuery(getStockMovementsQueryOptions(row.product.sku))
	const low = belowTarget(row)

	return (
		<Section
			title="Stock"
			aside={
				row.product.stockTarget === undefined
					? "No stock target"
					: `Target ${row.product.stockTarget}`
			}
		>
			<p className={cn("type-heading", low && "text-late")}>
				{row.stock ?? 0} in stock
				{low && <span className="ml-2 text-xs font-medium">below target</span>}
			</p>
			{movements.length === 0 ? (
				<p className="text-xs text-muted-foreground">No stock movements yet.</p>
			) : (
				<ul className="flex flex-col">
					{movements.slice(0, shownMovements).map((movement) => (
						<MovementRow key={movement.id} movement={movement} />
					))}
				</ul>
			)}
			{movements.length > shownMovements && (
				<p className="text-xs text-muted-foreground">
					The latest {shownMovements} of {movements.length} movements.
				</p>
			)}
		</Section>
	)
}

function ListingsSection(props: ProductProps) {
	const listings = shownListings(props.row.costs)

	return (
		<Section title="Listings">
			{listings.length === 0 ? (
				<p className="text-sm text-muted-foreground">Not listed in any shop.</p>
			) : (
				<ul className="flex flex-col">
					{listings.map((listing) => (
						<li key={listing.listingId} className="border-b last:border-b-0">
							<Link
								to="/listings"
								search={{ selected: listing.listingId }}
								className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto_1.25rem] items-center gap-x-3 text-sm hover:bg-muted lg:min-h-9"
							>
								<span className="min-w-0 truncate">
									<span className="font-medium">{platformLabels[listing.platformKey]}</span>{" "}
									<span className="text-xs text-muted-foreground">
										{listingStatusLabels[listing.status]}
									</span>
								</span>
								<span className="tabular-nums">{formatYen(listing.priceYen)}</span>
								<span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
									{yenOrUnknown(listing.leftYen)} left
								</span>
								<ChevronRight aria-hidden className="size-4 text-muted-foreground" />
							</Link>
						</li>
					))}
				</ul>
			)}
		</Section>
	)
}

function CostSections(props: ProductProps) {
	const { row } = props
	const { data: cost } = useSuspenseQuery(getProductCostQueryOptions(row.product.sku))
	const filamentName = useFilamentName()
	const packaging = cost.boughtWith.filter((part) => part.kind === "packaging")
	const listings = shownListings(row.costs)

	return (
		<>
			<Section title="Packaging">
				{packaging.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						None recorded. Claude adds it with SetProductPackaging.
					</p>
				) : (
					<ul className="flex flex-col">
						{packaging.map((part) => (
							<li
								key={part.name}
								className="flex items-baseline justify-between gap-3 border-b py-1 text-sm last:border-b-0"
							>
								<span className="min-w-0 wrap-break-word">
									{part.name}
									{part.quantity !== undefined && part.quantity > 1 && (
										<span className="text-muted-foreground"> × {part.quantity}</span>
									)}
								</span>
								<span className="tabular-nums">{formatYen(part.costYen)}</span>
							</li>
						))}
					</ul>
				)}
			</Section>
			{listings.length > 0 && (
				<Section title="What a sale leaves" aside="Before shipping">
					<div className="flex flex-col gap-5">
						{listings.map((listing) => (
							<PriceBreakdownView
								key={listing.listingId}
								listing={listing}
								designSlug={row.design?.slug}
								breakdown={priceBreakdown({ listing, cost, filamentName })}
							/>
						))}
					</div>
				</Section>
			)}
		</>
	)
}

function ProductFacts(props: ProductProps) {
	const { row } = props
	const each = costEach(row.costs)

	return (
		<div className="flex flex-col gap-0.5 px-3 pt-2 pb-3 text-sm">
			<p className="text-xs text-muted-foreground wrap-anywhere">
				{row.product.sku}
				{row.product.status === "retired" && " · retired"}
			</p>
			<p>
				<span className="text-muted-foreground">Design </span>
				{row.design ? (
					<Link
						to="/designs/$slug"
						params={{ slug: row.design.slug }}
						className="font-medium hover:underline"
					>
						{row.design.name}
					</Link>
				) : (
					"Unknown"
				)}
			</p>
			<p>
				<span className="text-muted-foreground">Cost each </span>
				{each === undefined ? "Unknown" : formatYen(each.yen)}
				{each?.estimated && <span className="text-xs text-muted-foreground"> est.</span>}
			</p>
			<RenameProduct key={row.product.sku} product={row.product} />
		</div>
	)
}

function ProductBody(props: ProductProps) {
	return (
		<>
			<ProductFacts row={props.row} />
			<PanelBoundary>
				<StockSection row={props.row} />
			</PanelBoundary>
			<ListingsSection row={props.row} />
			<PanelBoundary>
				<CostSections row={props.row} />
			</PanelBoundary>
		</>
	)
}

const useProductRow = (id: string) => useProductRows().find((row) => row.product.id === id)

function BackToProducts() {
	return (
		<Link
			to="/products"
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
		>
			<ChevronLeft aria-hidden className="size-5" />
			All products
		</Link>
	)
}

// One product on its own page, for a phone, where the table leaves no room beside it.
export function ProductPage(props: ProductPageProps) {
	const row = useProductRow(props.id)

	if (!row) {
		return (
			<div className="flex flex-col gap-2">
				<BackToProducts />
				<p className="text-sm">This product does not exist.</p>
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-3">
			<BackToProducts />
			<article className="flex max-w-2xl min-w-0 flex-col tile">
				<h1 className="px-3 pt-3 type-sheet wrap-anywhere">{row.product.title}</h1>
				<ProductBody row={row} />
			</article>
		</div>
	)
}

// The chosen row of the Products table, beside it.
export function ProductPanel(props: ProductPanelProps) {
	const row = useProductRow(props.id)

	if (!row) {
		return (
			<DetailPanel label="Product" title="Not found" onClose={props.onClose}>
				<p className="p-3 text-sm">This product does not exist.</p>
			</DetailPanel>
		)
	}

	return (
		<DetailPanel
			label={row.product.title}
			title={<h2 className="type-title wrap-anywhere">{row.product.title}</h2>}
			actions={
				<Link
					to="/products/$id"
					params={{ id: row.product.id }}
					aria-label="Open the full page"
					title="Open the full page"
					className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
				>
					<Maximize2 aria-hidden />
				</Link>
			}
			onClose={props.onClose}
		>
			<ProductBody row={row} />
		</DetailPanel>
	)
}
