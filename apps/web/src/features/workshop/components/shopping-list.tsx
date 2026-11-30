import { Panel } from "@/features/shared/components/panel"
import { levelMarks } from "@/features/workshop/level-mark"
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
						className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-3 tile px-3 py-2"
					>
						<h3
							className={cn(
								"rounded-md px-2 py-0.5 text-center text-sm font-medium",
								levelMarks[group.level],
							)}
						>
							{group.label}
						</h3>
						<ul className="flex flex-wrap gap-x-6 gap-y-1">
							{group.items.map((item) => (
								<li key={item.id} className="type-title wrap-anywhere">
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
