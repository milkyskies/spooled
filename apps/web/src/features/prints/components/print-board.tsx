import { useSuspenseQueries } from "@tanstack/react-query"
import { PrintFilters } from "@/features/prints/components/print-filters"
import { PrintRow } from "@/features/prints/components/print-row"
import {
	countNeedingDetails,
	designChoices,
	filterPrints,
	groupByStartDay,
} from "@/features/prints/print-list"
import { type PrintsSearch, showMore, shownAtOnce } from "@/features/prints/prints-search"
import { Button } from "@/features/shared/ui/button"
import { formatDayOfYear } from "@/lib/format"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { getPrintPhotoCountsQueryOptions } from "@/services/api/print-job/get-print-photo-counts-query-options"

interface PrintBoardProps {
	search: PrintsSearch
	onSearch: (search: PrintsSearch) => void
}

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

	const found = filterPrints(jobs.data, search)
	const shown = found.slice(0, search.shown ?? shownAtOnce)
	const more = Math.min(shownAtOnce, found.length - shown.length)

	return (
		<>
			<PrintFilters
				search={search}
				designs={designChoices(jobs.data, designs.data, search.design)}
				needingDetails={countNeedingDetails(jobs.data, search)}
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
			{groupByStartDay(shown).map((group) => (
				<section key={group.day} className="flex max-w-3xl flex-col gap-2">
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
		</>
	)
}
