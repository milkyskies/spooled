import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { listingStatusLabels, platformLabels } from "@/features/designs/cost-wording"
import type { BreakdownLine, PriceBreakdown, PriceSplit } from "@/features/products/price-breakdown"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ListingCost } from "@/models/design-costs"

interface PriceBreakdownViewProps {
	listing: ListingCost
	breakdown: PriceBreakdown
	designSlug: string | undefined
}

interface AmountRowProps {
	label: ReactNode
	detail?: string | undefined
	yen: number | undefined
	sign: "plus" | "minus" | "equals"
	depth?: 0 | 1
	strong?: boolean
	unknown?: ReactNode
}

interface SplitBarProps {
	split: PriceSplit
}

const signs = { plus: "", minus: "−", equals: "=" } as const

const amountText = (yen: number, sign: AmountRowProps["sign"]) => {
	if (sign === "minus") return `−${formatYen(yen)}`

	return formatYen(yen)
}

function AmountRow(props: AmountRowProps) {
	return (
		<li
			className={cn(
				"grid grid-cols-[1rem_minmax(0,1fr)_auto] items-baseline gap-x-2 py-1",
				props.depth === 1
					? "pl-4 text-xs text-muted-foreground"
					: "border-t text-sm first:border-t-0",
				props.strong && "font-medium",
			)}
		>
			<span aria-hidden className="text-muted-foreground">
				{props.depth === 1 ? "" : signs[props.sign]}
			</span>
			<span className="min-w-0 wrap-break-word">
				{props.label}
				{props.detail && <span className="text-muted-foreground"> · {props.detail}</span>}
			</span>
			<span
				className={cn(
					"text-right whitespace-nowrap tabular-nums",
					props.yen !== undefined && props.yen < 0 && props.sign === "equals" && "text-late",
				)}
			>
				{props.yen === undefined ? (
					<span className="text-late">Unknown</span>
				) : (
					amountText(props.yen, props.sign)
				)}
			</span>
			{props.unknown && props.yen === undefined && (
				<span className="col-start-2 col-end-4 text-xs text-muted-foreground">{props.unknown}</span>
			)}
		</li>
	)
}

const linkClass = "font-medium text-foreground underline underline-offset-2 hover:no-underline"

function SubLines(props: { lines: ReadonlyArray<BreakdownLine> }) {
	return props.lines
		.filter((entry) => entry.yen !== undefined)
		.map((entry) => (
			<AmountRow
				key={entry.key}
				label={entry.label}
				detail={entry.detail}
				yen={entry.yen}
				sign="minus"
				depth={1}
			/>
		))
}

const segments = [
	{ key: "feeYen", label: "Fee", className: "bg-muted-foreground/70" },
	{ key: "packagingYen", label: "Packaging", className: "bg-muted-foreground/35" },
	{ key: "itemYen", label: "Item", className: "bg-accent" },
	{ key: "leftYen", label: "Left", className: "bg-live" },
] as const

function SplitBar(props: SplitBarProps) {
	const shown = segments.map((segment) => ({
		...segment,
		yen: Math.max(0, props.split[segment.key]),
	}))
	const whole = shown.reduce((sum, segment) => sum + segment.yen, 0)

	if (whole === 0) return null

	return (
		<div className="flex flex-col gap-1.5 pt-2">
			<div
				role="img"
				aria-label={shown.map((segment) => `${segment.label} ${formatYen(segment.yen)}`).join(", ")}
				className="flex h-2 w-full overflow-hidden rounded-[3px] bg-muted"
			>
				{shown.map((segment) => (
					<span
						key={segment.key}
						className={segment.className}
						style={{ width: `${(segment.yen / whole) * 100}%` }}
					/>
				))}
			</div>
			<ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
				{shown.map((segment) => (
					<li key={segment.key} className="flex items-center gap-1.5 whitespace-nowrap">
						<span aria-hidden className={cn("size-2 rounded-[2px]", segment.className)} />
						{segment.label} {Math.round((segment.yen / whole) * 100)}%
					</li>
				))}
			</ul>
		</div>
	)
}

// One listing's price, taken apart line by line down to what a sale leaves before shipping.
export function PriceBreakdownView(props: PriceBreakdownViewProps) {
	const { listing, breakdown } = props
	const shop = platformLabels[listing.platformKey]

	const printLink = props.designSlug ? (
		<>
			Unknown until a print of this product is recorded.{" "}
			<Link to="/prints" search={{ design: props.designSlug }} className={linkClass}>
				Its prints
			</Link>
		</>
	) : (
		"Unknown until a print of this product is recorded."
	)

	return (
		<section aria-label={`${shop} price breakdown`} className="flex flex-col">
			<h4 className="flex flex-wrap items-baseline gap-x-2 pb-1">
				<Link
					to="/listings"
					search={{ selected: listing.listingId }}
					className="text-sm font-medium hover:underline"
				>
					{shop}
				</Link>
				<span className="text-xs text-muted-foreground">{listingStatusLabels[listing.status]}</span>
			</h4>
			<ol className="flex flex-col">
				<AmountRow label="Price" yen={breakdown.priceYen} sign="plus" />
				<AmountRow
					label={`${shop} fee`}
					yen={breakdown.feeYen}
					sign="minus"
					unknown={`No fee rule for ${shop} yet. Claude adds one with SetPlatformFee.`}
				/>
				<AmountRow
					label="Packaging"
					yen={breakdown.packaging.yen}
					sign="minus"
					unknown="No packaging recorded for this product. Claude adds it with SetProductPackaging."
				/>
				<SubLines lines={breakdown.packaging.lines} />
				<AmountRow label="Item cost" yen={breakdown.item.yen} sign="minus" unknown={printLink} />
				<SubLines lines={breakdown.item.lines} />
				<AmountRow label="Left per sale" yen={breakdown.leftYen} sign="equals" strong />
				<li className="border-t py-1 pl-6 text-xs text-muted-foreground">
					Shipping is not counted.
				</li>
			</ol>
			{breakdown.split && <SplitBar split={breakdown.split} />}
		</section>
	)
}
