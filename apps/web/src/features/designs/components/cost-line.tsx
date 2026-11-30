import { cn } from "@/lib/utils"

interface CostLineProps {
	label: string
	value: string
	note?: string | undefined
	strong?: boolean
}

export function CostLine(props: CostLineProps) {
	return (
		<div className="border-b py-1 last:border-b-0">
			<div className="flex items-baseline justify-between gap-3">
				<dt className="shrink-0 text-xs text-muted-foreground">{props.label}</dt>
				<dd
					className={cn(
						"min-w-0 text-right wrap-anywhere",
						props.strong ? "type-heading" : "text-sm font-medium",
					)}
				>
					{props.value}
				</dd>
			</div>
			{props.note && (
				<dd className="text-right text-xs text-muted-foreground wrap-anywhere">{props.note}</dd>
			)}
		</div>
	)
}
