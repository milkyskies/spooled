import { cn } from "@/lib/utils"

interface CostLineProps {
	label: string
	value: string
	note?: string | undefined
	strong?: boolean
}

export function CostLine(props: CostLineProps) {
	return (
		<div className="border-b border-dashed border-ticket-foreground/25 py-1 last:border-b-0">
			<div className="flex items-baseline justify-between gap-3">
				<dt className="shrink-0 text-xs uppercase text-ticket-foreground/70">{props.label}</dt>
				<dd
					className={cn(
						"min-w-0 text-right text-sm font-medium wrap-anywhere",
						props.strong && "font-heading text-xl font-bold leading-tight",
					)}
				>
					{props.value}
				</dd>
			</div>
			{props.note && (
				<dd className="text-right text-xs text-ticket-foreground/70 wrap-anywhere">{props.note}</dd>
			)}
		</div>
	)
}
