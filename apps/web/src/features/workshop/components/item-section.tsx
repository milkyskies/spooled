import { Panel } from "@/features/shared/components/panel"
import { ItemText } from "@/features/workshop/components/item-text"
import type { WorkshopItem } from "@/models/workshop-item"

interface ItemSectionProps {
	title: string
	empty: string
	items: ReadonlyArray<WorkshopItem>
}

export function ItemSection(props: ItemSectionProps) {
	return (
		<Panel title={props.title} aside={props.items.length > 0 && props.items.length}>
			{props.items.length === 0 ? (
				<p className="text-sm text-muted-foreground">{props.empty}</p>
			) : (
				<ul className="divide-y divide-dashed divide-ticket-foreground/25 bg-ticket px-3 py-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
					{props.items.map((item) => (
						<li key={item.id} className="py-1.5">
							<ItemText item={item} />
						</li>
					))}
				</ul>
			)}
		</Panel>
	)
}
