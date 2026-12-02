import { Link } from "@tanstack/react-router"
import { CircleHelp } from "lucide-react"
import { gramsText } from "@/features/prints/print-detail-wording"
import type { PrintsSearch } from "@/features/prints/prints-search"
import { outcomeLabels, printMinutesText } from "@/features/shared/print-wording"
import { japanClock } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrintJob } from "@/models/print-job"

interface PrintRowProps {
	job: PrintJob
	search: PrintsSearch
}

export function PrintRow(props: PrintRowProps) {
	const job = props.job

	return (
		<li>
			<Link
				to="/prints/$id"
				params={{ id: job.id }}
				state={{ fromPrints: props.search }}
				className="grid min-h-14 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-md px-3 py-2 -outline-offset-2 hover:bg-muted"
			>
				<time className="text-sm text-muted-foreground" dateTime={job.startedAt.toISOString()}>
					{japanClock(job.startedAt)}
				</time>
				<span className="min-w-0">
					<span className="block type-heading wrap-anywhere">{job.title}</span>
					<span
						className={cn(
							"flex items-center gap-1.5 text-sm",
							job.outcome === "failed" ? "font-medium text-late" : "text-muted-foreground",
						)}
					>
						{outcomeLabels[job.outcome]}
						{job.needsDetails && (
							<CircleHelp aria-label="Needs details" className="size-4 shrink-0 text-foreground" />
						)}
					</span>
				</span>
				<span className="text-right text-sm">
					<span className="block">{printMinutesText(job.minutes)}</span>
					<span className={cn("block", job.grams === undefined && "text-muted-foreground")}>
						{gramsText(job.grams)}
					</span>
				</span>
			</Link>
		</li>
	)
}
