import { Camera, CircleHelp } from "lucide-react"
import { photoCountText } from "@/features/prints/print-photo-wording"
import type { PrintSort, PrintsSearch } from "@/features/prints/prints-search"
import { sortDirection } from "@/features/prints/prints-search"
import { type DataColumn, DataTable } from "@/features/shared/components/data-table"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { outcomeLabels, printGramsText, printMinutesText } from "@/features/shared/print-wording"
import { formatDate, formatYen, japanClock, japanDay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrintJob } from "@/models/print-job"

interface PrintTableProps {
	jobs: ReadonlyArray<PrintJob>
	search: PrintsSearch
	photoCounts: ReadonlyMap<string, number>
	designName: (slug: string) => string
	onSelect: (job: PrintJob) => void
	onSort: (sort: PrintSort) => void
}

export function PrintTable(props: PrintTableProps) {
	const columns: ReadonlyArray<DataColumn<PrintJob, PrintSort | "picture">> = [
		{
			key: "picture",
			header: "Plate",
			className: "w-16 py-1",
			cell: (job) => <PlatePicture plateId={job.plateId} name={job.title} size="row" />,
		},
		{
			key: "started",
			header: "Started",
			sortable: true,
			className: "w-[5.25rem] whitespace-nowrap",
			cell: (job) => (
				<time dateTime={job.startedAt.toISOString()} className="flex flex-col">
					<span>{formatDate(japanDay(job.startedAt))}</span>
					<span className="text-xs text-muted-foreground">{japanClock(job.startedAt)}</span>
				</time>
			),
		},
		{
			key: "name",
			header: "Name",
			sortable: true,
			cell: (job) => {
				const photos = props.photoCounts.get(job.id) ?? 0

				return (
					<span className="flex min-w-0 flex-col">
						<span className="flex min-w-0 items-center gap-1.5 font-medium">
							<span className="truncate">{job.title}</span>
							{job.needsDetails && (
								<CircleHelp aria-label="Needs details" className="size-4 shrink-0" />
							)}
							{photos > 0 && (
								<span className="flex shrink-0 items-center gap-0.5 text-xs font-normal text-muted-foreground">
									<Camera aria-hidden className="size-3.5" />
									<span className="sr-only">{photoCountText(photos)}</span>
									<span aria-hidden>{photos}</span>
								</span>
							)}
						</span>
						<span className="truncate text-xs text-muted-foreground">
							{job.designSlug === undefined ? "No design" : props.designName(job.designSlug)}
						</span>
					</span>
				)
			},
		},
		{
			key: "result",
			header: "Result",
			sortable: true,
			className: "w-[5.25rem]",
			cell: (job) => (
				<span className={cn(job.outcome === "failed" && "font-medium text-late")}>
					{outcomeLabels[job.outcome]}
				</span>
			),
		},
		{
			key: "minutes",
			header: "Time",
			sortable: true,
			secondary: true,
			align: "end",
			className: "w-[5rem] whitespace-nowrap",
			cell: (job) => printMinutesText(job.minutes),
		},
		{
			key: "grams",
			header: "Grams",
			sortable: true,
			align: "end",
			className: "w-[4.75rem] whitespace-nowrap",
			cell: (job) =>
				job.grams === undefined ? (
					<span className="text-muted-foreground" title="Not recorded">
						—
					</span>
				) : (
					printGramsText(job)
				),
		},
		{
			key: "cost",
			header: "Cost",
			sortable: true,
			secondary: true,
			align: "end",
			className: "w-[4.5rem] whitespace-nowrap",
			cell: (job) =>
				job.totalCostYen === undefined ? (
					<span className="text-muted-foreground">—</span>
				) : (
					formatYen(job.totalCostYen)
				),
		},
	]

	return (
		<DataTable
			label="Prints"
			columns={columns}
			rows={props.jobs}
			rowId={(job) => job.id}
			selectedId={props.search.print}
			onSelect={props.onSelect}
			sort={{ key: props.search.sort ?? "started", direction: sortDirection(props.search) }}
			onSort={(key) => key !== "picture" && props.onSort(key)}
		/>
	)
}
