import { Panel } from "@/features/shared/components/panel"
import type { ShoppingGroup } from "@/features/workshop/workshop-groups"
import { cn } from "@/lib/utils"

interface ShoppingListProps {
	groups: ReadonlyArray<ShoppingGroup>
}

export function ShoppingList(props: ShoppingListProps) {
	return (
		<Panel title="Shopping list">
			<div className="flex flex-col gap-2">
				{props.groups.map((group) => (
					<section
						key={group.level}
						className={cn(
							"grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-x-3 border-l-[6px] bg-ticket px-3 py-2 text-ticket-foreground",
							group.level === "out" ? "border-late" : "border-rail",
						)}
					>
						<h3
							className={cn(
								"font-heading text-2xl font-bold uppercase leading-none",
								group.level === "out" && "text-late",
							)}
						>
							{group.label}
						</h3>
						<ul className="flex flex-wrap gap-x-6 gap-y-1">
							{group.items.map((item) => (
								<li
									key={item.id}
									className="font-heading text-2xl font-semibold leading-tight wrap-anywhere"
								>
									{item.name}
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</Panel>
	)
}
