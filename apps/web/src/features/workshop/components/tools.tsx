import { useSuspenseQueries } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { AddPart } from "@/features/shared/components/add-part"
import type { TableSort } from "@/features/shared/table-sort"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { Input } from "@/features/shared/ui/input"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { ShoppingList } from "@/features/workshop/components/shopping-list"
import { ToolPanel, ToolView } from "@/features/workshop/components/tool-detail"
import { ToolTable } from "@/features/workshop/components/tool-table"
import {
	filterTools,
	kindGroupLabels,
	type ToolKind,
	toolKinds,
	toolRows,
} from "@/features/workshop/tool-rows"
import { groupShopping } from "@/features/workshop/workshop-groups"
import { cn } from "@/lib/utils"
import type { WorkshopItem } from "@/models/workshop-item"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getFittedQueryOptions } from "@/services/api/fitted/get-fitted-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getWorkshopItemsQueryOptions } from "@/services/api/workshop-item/get-workshop-items-query-options"

interface KindChipProps {
	label: string
	count: number
	pressed: boolean
	onPress: () => void
}

function KindChip(props: KindChipProps) {
	return (
		<button
			type="button"
			aria-pressed={props.pressed}
			className={cn(
				"flex min-h-9 shrink-0 items-baseline gap-1.5 rounded-md border border-input px-3 text-sm hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
				props.pressed && "border-primary bg-primary text-primary-foreground hover:border-primary",
			)}
			onClick={props.onPress}
		>
			<span className="font-medium">{props.label}</span>
			<span className={cn("text-xs", props.pressed ? "opacity-80" : "text-muted-foreground")}>
				{props.count}
			</span>
		</button>
	)
}

interface ToolsProps {
	selectedId: string | undefined
	// Choosing a row on a desktop, which replaces the address so the arrow keys leave no trail of history.
	onSelect: (id: string) => void
	// Opening one item as a view of its own on a phone, which the back button closes.
	onShow: (id: string) => void
	onClose: () => void
	// The page's other panels, which go below the table and step aside while a phone shows one item.
	children: ReactNode
}

export function Tools(props: ToolsProps) {
	const [items, nozzles, beds, fitted] = useSuspenseQueries({
		queries: [
			getWorkshopItemsQueryOptions(),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
			getFittedQueryOptions(),
		],
	})
	const besideDetail = useListBesideDetail()
	const [text, setText] = useState("")
	const [kind, setKind] = useState<ToolKind | undefined>(undefined)
	const [shopping, setShopping] = useState(false)
	const [sort, setSort] = useState<TableSort | undefined>(undefined)
	const [failed, setFailed] = useState<WorkshopItem>()

	const all = toolRows(items.data, nozzles.data, beds.data, fitted.data)
	const rows = filterTools(all, { text, kind, shopping })
	const selected = all.find((row) => row.id === props.selectedId)
	const shoppingGroups = groupShopping(items.data)

	// A row shows its own failure, except when the supply was deleted elsewhere and the refetch takes the row away.
	const removed = failed && !items.data.some((item) => item.id === failed.id) ? failed : undefined

	const emptyText = (() => {
		if (all.length === 0) return "Nothing listed yet. Claude adds workshop items through MCP."

		return "Nothing matches the filters."
	})()

	if (!besideDetail && selected) {
		return (
			<ToolView key={selected.id} row={selected} onClose={props.onClose} onFailed={setFailed} />
		)
	}

	return (
		<div className="flex flex-col gap-8">
			{shoppingGroups.length > 0 && <ShoppingList groups={shoppingGroups} />}
			<div
				className={cn(
					"grid items-start gap-6",
					besideDetail && selected && "grid-cols-[minmax(0,1fr)_clamp(20rem,34%,32rem)]",
				)}
			>
				<div className="flex min-w-0 flex-col gap-3">
					<header className="flex flex-col gap-3">
						<div className="flex items-baseline justify-between gap-3 border-b pb-1">
							<h1 className="type-heading">Tools</h1>
							<p className="text-xs text-muted-foreground">
								{rows.length === all.length ? all.length : `${rows.length} of ${all.length}`}
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-x-5 gap-y-1">
							<Input
								type="search"
								aria-label="Search the workshop"
								placeholder="Search: tape, 0.4, shelf"
								autoComplete="off"
								className="min-w-0 flex-1 basis-60"
								value={text}
								onChange={(event) => setText(event.target.value)}
							/>
							{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
							<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
								<Checkbox checked={shopping} onCheckedChange={setShopping} />
								Low or out
							</label>
						</div>
						<fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
							<legend className="sr-only">Kind</legend>
							<KindChip
								label="All"
								count={all.length}
								pressed={kind === undefined}
								onPress={() => setKind(undefined)}
							/>
							{toolKinds.map((each) => (
								<KindChip
									key={each}
									label={kindGroupLabels[each]}
									count={all.filter((row) => row.kind === each).length}
									pressed={kind === each}
									onPress={() => setKind(kind === each ? undefined : each)}
								/>
							))}
						</fieldset>
					</header>
					{removed && (
						<p role="alert" className="text-sm font-medium text-late wrap-anywhere">
							The level did not change. {removed.name} is no longer on the supplies list.
						</p>
					)}
					<ToolTable
						rows={rows}
						selectedId={selected?.id}
						sort={sort}
						empty={emptyText}
						onSelect={props.onSelect}
						onShow={props.onShow}
						onSortChange={setSort}
						onFailed={setFailed}
					/>
					{besideDetail && (
						<p className="text-xs text-muted-foreground">Up and down choose an item.</p>
					)}
					<div className="flex flex-wrap items-start gap-3">
						<AddPart for="nozzle" />
						<AddPart for="bed" />
					</div>
				</div>
				{besideDetail && selected && (
					<ToolPanel
						key={selected.id}
						row={selected}
						onClose={props.onClose}
						onFailed={setFailed}
					/>
				)}
			</div>
			{props.children}
		</div>
	)
}
