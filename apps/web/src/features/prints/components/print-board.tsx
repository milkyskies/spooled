import { useSuspenseQueries } from "@tanstack/react-query"
import { PrintFilters } from "@/features/prints/components/print-filters"
import { PrintPanel } from "@/features/prints/components/print-panel"
import { PrintRow } from "@/features/prints/components/print-row"
import { PrintTable } from "@/features/prints/components/print-table"
import {
	countNeedingDetails,
	designChoices,
	filterPrints,
	groupByStartDay,
	sortPrints,
} from "@/features/prints/print-list"
import {
	changeSort,
	type PrintsSearch,
	selectPrint,
	showMore,
	shownAtOnce,
	sortDirection,
} from "@/features/prints/prints-search"
import { Button } from "@/features/shared/ui/button"
import { formatDayOfYear } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { getPrintPhotoCountsQueryOptions } from "@/services/api/print-job/get-print-photo-counts-query-options"

interface PrintBoardProps {
	search: PrintsSearch
	onSearch: (search: PrintsSearch) => void
}

// A table with the selected print beside it on a desktop. On a phone the prints stay a list by day, and a print opens as its own page.
export function PrintBoard(props: PrintBoardProps) {
	const { search, onSearch } = props
	const [jobs, designs, photoCounts] = useSuspenseQueries({
		queries: [
			getPrintJobsQueryOptions(),
			getDesignsQueryOptions(),
			getPrintPhotoCountsQueryOptions(),
		],
	})

	if (jobs.data.length === 0) {
		return <p className="text-sm text-muted-foreground">No prints recorded yet.</p>
	}

	const found = sortPrints(
		filterPrints(jobs.data, search),
		search.sort ?? "started",
		sortDirection(search),
	)
	const shown = found.slice(0, search.shown ?? shownAtOnce)
	const more = Math.min(shownAtOnce, found.length - shown.length)
	const designName = (slug: string) =>
		designs.data.find((design) => design.slug === slug)?.name ?? slug

	return (
		<div
			className={cn(
				"grid items-start gap-x-6 gap-y-4",
				search.print !== undefined &&
					"lg:grid-cols-[minmax(0,1fr)_26rem] 2xl:grid-cols-[minmax(0,1fr)_32rem]",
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
				{shown.length > 0 && (
					<div className="hidden lg:block">
						<PrintTable
							jobs={shown}
							search={search}
							photoCounts={photoCounts.data}
							designName={designName}
							onSelect={(job) => onSearch(selectPrint(search, job.id))}
							onSort={(sort) => onSearch(changeSort(search, sort))}
						/>
					</div>
				)}
				<div className="flex flex-col gap-4 lg:hidden">
					{groupByStartDay(shown).map((group) => (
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
				</div>
				{more > 0 && (
					<Button variant="outline" className="w-fit" onClick={() => onSearch(showMore(search))}>
						Show {more} more
					</Button>
				)}
			</div>
			{search.print !== undefined && (
				<div className="hidden min-w-0 lg:block">
					<PrintPanel id={search.print} onClose={() => onSearch(selectPrint(search, undefined))} />
				</div>
			)}
		</div>
	)
}
