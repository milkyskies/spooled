import { useSuspenseQueries } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { useState } from "react"
import { DataTable, type TableColumn } from "@/features/shared/components/data-table"
import { EmptyDetailPanel } from "@/features/shared/components/detail-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import type { TableSort } from "@/features/shared/table-sort"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { BoughtRecently } from "@/features/shopping/components/bought-recently"
import { QuickAdd } from "@/features/shopping/components/quick-add"
import { ShoppingChecklist } from "@/features/shopping/components/shopping-checklist"
import { ShoppingDetail } from "@/features/shopping/components/shopping-detail"
import { groupByWhere, knownWheres, whereLabel } from "@/features/shopping/shopping-groups"
import { whenWording } from "@/features/shopping/shopping-wording"
import type { ShoppingItem } from "@/models/shopping-item"
import {
	getNeededShoppingQueryOptions,
	getRecentShoppingQueryOptions,
} from "@/services/api/shopping/get-shopping-list-query-options"

interface ShoppingPageProps {
	selected: string | undefined
	onSelect: (id: string | undefined) => void
}

const muted = (text: string) => <span className="text-muted-foreground">{text}</span>

const shoppingColumns = (now: Date): ReadonlyArray<TableColumn<ShoppingItem>> => [
	{
		key: "name",
		header: "What",
		sortValue: (item) => item.name.toLowerCase(),
		cell: (item) => (
			<span className="flex min-w-0 items-center gap-1.5">
				<span className="truncate font-medium">{item.name}</span>
				{item.link && (
					<a
						href={item.link}
						target="_blank"
						rel="noreferrer"
						aria-label={`Open the link for ${item.name}`}
						className="shrink-0 text-muted-foreground hover:text-foreground"
						onClick={(event) => event.stopPropagation()}
					>
						<ExternalLink aria-hidden className="size-3.5" />
					</a>
				)}
			</span>
		),
	},
	{
		key: "count",
		header: "Count",
		align: "end",
		firstDirection: "desc",
		sortValue: (item) => item.count,
		className: "w-16",
		cell: (item) => item.count,
	},
	{
		key: "reason",
		header: "Why",
		className: "w-[30%]",
		cell: (item) =>
			item.reason ? <span className="line-clamp-2">{item.reason}</span> : muted("–"),
	},
	{
		key: "design",
		header: "For",
		sortValue: (item) => item.designName?.toLowerCase(),
		className: "hidden w-36 @[46rem]/table:table-cell",
		cell: (item) =>
			item.designName ? <span className="truncate">{item.designName}</span> : muted("–"),
	},
	{
		key: "addedBy",
		header: "Added by",
		sortValue: (item) => item.addedBy,
		className: "hidden w-24 @[38rem]/table:table-cell",
		cell: (item) => <span className="truncate">{item.addedBy}</span>,
	},
	{
		key: "added",
		header: "When",
		align: "end",
		firstDirection: "desc",
		sortValue: (item) => item.createdAt.getTime(),
		className: "w-20",
		cell: (item) => whenWording(item.createdAt, now),
	},
]

export function ShoppingPage(props: ShoppingPageProps) {
	const [needed, recent] = useSuspenseQueries({
		queries: [getNeededShoppingQueryOptions(), getRecentShoppingQueryOptions()],
	})
	const besideDetail = useListBesideDetail()
	const [sort, setSort] = useState<TableSort | undefined>()

	const groups = groupByWhere(needed.data)
	const wheres = knownWheres([...needed.data, ...recent.data])
	const selectedItem = besideDetail
		? needed.data.find((item) => item.id === props.selected)
		: undefined

	const header = (
		<div className="flex items-baseline justify-between gap-3 border-b pb-1">
			<h1 className="type-heading">Shopping</h1>
			<p className="text-xs text-muted-foreground">{needed.data.length} to buy</p>
		</div>
	)

	if (!besideDetail) {
		return (
			<div className="flex flex-col gap-4">
				{header}
				<ShoppingChecklist groups={groups} />
				<BoughtRecently items={recent.data} />
				<details className="flex flex-col gap-3">
					<summary className="flex min-h-11 cursor-pointer items-center border-b text-sm font-medium">
						Add an item
					</summary>
					<QuickAdd wheres={wheres} className="pt-3" />
				</details>
			</div>
		)
	}

	const columns = shoppingColumns(new Date())

	return (
		<div className="grid grid-cols-[minmax(0,1fr)_clamp(20rem,32%,28rem)] items-start gap-6">
			<div className="flex min-w-0 flex-col gap-4">
				{header}
				<QuickAdd wheres={wheres} />
				{groups.length === 0 && (
					<p className="text-sm text-muted-foreground">
						Nothing to buy. Agents add items through MCP, or add one above.
					</p>
				)}
				{groups.map((group) => (
					<section key={group.key} aria-label={whereLabel(group)} className="flex flex-col gap-1">
						<h2 className="flex items-baseline justify-between gap-3 text-sm font-medium">
							{whereLabel(group)}
							<span className="text-xs font-normal text-muted-foreground">
								{group.items.length}
							</span>
						</h2>
						<DataTable
							label={whereLabel(group)}
							columns={columns}
							rows={group.items}
							rowId={(item) => item.id}
							selectedId={props.selected}
							sort={sort}
							empty="Nothing here."
							onSelect={props.onSelect}
							onOpen={props.onSelect}
							onSortChange={setSort}
						/>
					</section>
				))}
				<BoughtRecently items={recent.data} />
			</div>
			<div className="min-w-0">
				{selectedItem ? (
					<PanelBoundary>
						<ShoppingDetail
							key={selectedItem.id}
							item={selectedItem}
							wheres={wheres}
							onClose={() => props.onSelect(undefined)}
						/>
					</PanelBoundary>
				) : (
					<EmptyDetailPanel>
						Choose an item to change it, mark it bought or drop it.
					</EmptyDetailPanel>
				)}
			</div>
		</div>
	)
}
