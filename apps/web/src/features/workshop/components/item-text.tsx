import type { WorkshopItem } from "@/models/workshop-item"

interface ItemTextProps {
	item: WorkshopItem
}

export function ItemText(props: ItemTextProps) {
	return (
		<div className="min-w-0 wrap-anywhere">
			<div className="flex flex-wrap items-baseline justify-between gap-x-3">
				<h3 className="font-heading text-xl font-semibold leading-tight">{props.item.name}</h3>
				{props.item.place && <p className="text-xs">{props.item.place}</p>}
			</div>
			{props.item.note && <p className="text-xs text-ticket-foreground/70">{props.item.note}</p>}
		</div>
	)
}
