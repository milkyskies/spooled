import { Camera, CircleHelp } from "lucide-react"
import { printSortValue } from "@/features/prints/print-list"
import { photoCountText } from "@/features/prints/print-photo-wording"
import type { TableColumn } from "@/features/shared/components/data-table"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { outcomeLabels, printGramsText, printMinutesText } from "@/features/shared/print-wording"
import { formatDate, formatYen, japanClock, japanDay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrintJob } from "@/models/print-job"

// Time and cost step aside when the table is narrow, such as beside the panel, which shows both.
const narrowHidden = "hidden @[36rem]/table:table-cell"

export const printColumns = (
	photoCounts: ReadonlyMap<string, number>,
	designName: (slug: string) => string,
): ReadonlyArray<TableColumn<PrintJob>> => [
	{
		key: "picture",
		header: "Plate",
		className: "w-[4.5rem] py-1",
		cell: (job) => <PlatePicture plateId={job.plateId} name={job.title} size="row" />,
	},
	{
		key: "started",
		sortValue: printSortValue("started"),
		firstDirection: "desc",
		header: "Started",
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
		sortValue: printSortValue("name"),
		header: "Name",
		cell: (job) => {
			const photos = photoCounts.get(job.id) ?? 0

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
						{job.designSlug === undefined ? "No design" : designName(job.designSlug)}
					</span>
				</span>
			)
		},
	},
	{
		key: "result",
		sortValue: printSortValue("result"),
		header: "Result",
		className: "w-[5.25rem]",
		cell: (job) => (
			<span className={cn(job.outcome === "failed" && "font-medium text-late")}>
				{outcomeLabels[job.outcome]}
			</span>
		),
	},
	{
		key: "minutes",
		sortValue: printSortValue("minutes"),
		firstDirection: "desc",
		header: "Time",
		align: "end",
		className: cn("w-[5rem] whitespace-nowrap", narrowHidden),
		cell: (job) => printMinutesText(job.minutes),
	},
	{
		key: "grams",
		sortValue: printSortValue("grams"),
		firstDirection: "desc",
		header: "Grams",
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
		sortValue: printSortValue("cost"),
		firstDirection: "desc",
		header: "Cost",
		align: "end",
		className: cn("w-[4.5rem] whitespace-nowrap", narrowHidden),
		cell: (job) =>
			job.totalCostYen === undefined ? (
				<span className="text-muted-foreground">—</span>
			) : (
				formatYen(job.totalCostYen)
			),
	},
]
