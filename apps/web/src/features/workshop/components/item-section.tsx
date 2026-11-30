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
				<ul className="divide-y tile px-3 py-1">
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
