import { useSuspenseQuery } from "@tanstack/react-query"
import { ItemSection } from "@/features/workshop/components/item-section"
import { ShoppingList } from "@/features/workshop/components/shopping-list"
import { SupplySection } from "@/features/workshop/components/supply-section"
import { groupShopping } from "@/features/workshop/workshop-groups"
import { getWorkshopItemsQueryOptions } from "@/services/api/workshop-item/get-workshop-items-query-options"

export function Workshop() {
	const { data: items } = useSuspenseQuery(getWorkshopItemsQueryOptions())
	const shopping = groupShopping(items)

	return (
		<div className="flex flex-col gap-6">
			{shopping.length > 0 && <ShoppingList groups={shopping} />}
			<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
				<div className="flex min-w-0 flex-col gap-6">
					<ItemSection
						title="Equipment"
						empty="No equipment listed yet. Claude adds it through MCP."
						items={items.filter((item) => item.kind === "equipment")}
					/>
					<ItemSection
						title="Tools"
						empty="No tools listed yet. Claude adds them through MCP."
						items={items.filter((item) => item.kind === "tool")}
					/>
				</div>
				<SupplySection items={items.filter((item) => item.kind === "supply")} />
			</div>
		</div>
	)
}
