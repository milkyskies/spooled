import { useSuspenseQueries } from "@tanstack/react-query"
import { printColumns } from "@/features/prints/components/print-columns"
import { PrintFilters } from "@/features/prints/components/print-filters"
import { PrintPanel } from "@/features/prints/components/print-panel"
import { PrintRow } from "@/features/prints/components/print-row"
import {
	countNeedingDetails,
	designChoices,
	filterPrints,
	groupByStartDay,
	printSortValue,
} from "@/features/prints/print-list"
import {
	type PrintsSearch,
	printsTableSort,
	selectPrint,
	showMore,
	shownAtOnce,
	withTableSort,
} from "@/features/prints/prints-search"
import { DataTable } from "@/features/shared/components/data-table"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { sortRows } from "@/features/shared/table-sort"
import { Button } from "@/features/shared/ui/button"
import { useListBesideDetail } from "@/features/shared/use-media-query"
import { formatDayOfYear } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { getPrintPhotoCountsQueryOptions } from "@/services/api/print-job/get-print-photo-counts-query-options"

interface PrintBoardProps {
	search: PrintsSearch
	onSearch: (search: PrintsSearch) => void
	onOpen: (id: string) => void
}

// A table with the selected print beside it from 1024 px. On a phone the prints stay a list by day, and a print opens as its own page.
export function PrintBoard(props: PrintBoardProps) {
	const { search, onSearch } = props
	const [jobs, designs, photoCounts] = useSuspenseQueries({
		queries: [
			getPrintJobsQueryOptions(),
			getDesignsQueryOptions(),
			getPrintPhotoCountsQueryOptions(),
		],
	})
	const besideDetail = useListBesideDetail()

	if (jobs.data.length === 0) {
		return <p className="text-sm text-muted-foreground">No prints recorded yet.</p>
	}

	const sort = printsTableSort(search)
	const found = sortRows(
		filterPrints(jobs.data, search),
		printSortValue(search.sort ?? "started"),
		sort.direction,
	)
	const shown = found.slice(0, search.shown ?? shownAtOnce)
	const more = Math.min(shownAtOnce, found.length - shown.length)
	const designName = (slug: string) =>
		designs.data.find((design) => design.slug === slug)?.name ?? slug
	const selected = besideDetail ? search.print : undefined

	return (
		<div
			className={cn(
				"grid items-start gap-x-6 gap-y-4",
				selected !== undefined && "grid-cols-[minmax(0,1fr)_clamp(22rem,34%,32rem)]",
			)}
		>
			<div className="flex min-w-0 flex-col gap-4">
				<PrintFilters
					search={search}
					designs={designChoices(jobs.data, designs.data, search.design)}
					needingDetails={countNeedingDetails(jobs.data, search)}
					shown={shown.length}
					found={found.length}
					onChange={onSearch}
				/>
				{found.length === 0 && (
					<div className="flex flex-col items-start gap-2">
						<p className="text-sm text-muted-foreground">No print passes these filters.</p>
						<Button variant="outline" onClick={() => onSearch({})}>
							Show every print
						</Button>
					</div>
				)}
				{shown.length > 0 && besideDetail && (
					<>
						<DataTable
							label="Prints"
							columns={printColumns(photoCounts.data, designName)}
							rows={shown}
							rowId={(job) => job.id}
							selectedId={selected}
							sort={sort}
							empty="No print passes these filters."
							onSelect={(id) => onSearch(selectPrint(search, id))}
							onOpen={props.onOpen}
							onSortChange={(next) => onSearch(withTableSort(search, next))}
						/>
						<p className="text-xs text-muted-foreground">
							Up and down choose a print, Enter opens its full page.
						</p>
					</>
				)}
				{!besideDetail &&
					groupByStartDay(shown).map((group) => (
						<section key={group.day} className="flex flex-col gap-2">
							<h3 className="type-heading">{formatDayOfYear(group.day)}</h3>
							<ul className="divide-y overflow-hidden tile">
								{group.jobs.map((job) => (
									<PrintRow
										key={job.id}
										job={job}
										search={search}
										photos={photoCounts.data.get(job.id) ?? 0}
									/>
								))}
							</ul>
						</section>
					))}
				{more > 0 && (
					<Button variant="outline" className="w-fit" onClick={() => onSearch(showMore(search))}>
						Show {more} more
					</Button>
				)}
			</div>
			{selected !== undefined && (
				<PanelBoundary key={selected}>
					<PrintPanel id={selected} onClose={() => onSearch(selectPrint(search, undefined))} />
				</PanelBoundary>
			)}
		</div>
	)
}
