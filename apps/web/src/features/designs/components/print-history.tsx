import { useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { printFacts, printSetupText } from "@/features/designs/print-history-wording"
import { Panel } from "@/features/shared/components/panel"
import { Button } from "@/features/shared/ui/button"
import { formatDate, formatMinutes, todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getDesignPrintJobsQueryOptions } from "@/services/api/print-job/get-design-print-jobs-query-options"

interface PrintHistoryProps {
	designSlug: string
}

const shownAtFirst = 10

export function PrintHistory(props: PrintHistoryProps) {
	const [jobs, nozzles, beds] = useSuspenseQueries({
		queries: [
			getDesignPrintJobsQueryOptions(props.designSlug),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
		],
	})
	const [showAll, setShowAll] = useState(false)

	if (jobs.data.length === 0) return null

	const shown = showAll ? jobs.data : jobs.data.slice(0, shownAtFirst)
	const hidden = jobs.data.length - shown.length

	return (
		<Panel title="Prints" aside={jobs.data.length}>
			<ul className="max-w-xl divide-y divide-dashed divide-ticket-foreground/25 bg-ticket px-3 py-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
				{shown.map((job) => (
					<li key={job.id} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] gap-x-3 py-2">
						<time className="text-sm" dateTime={job.startedAt.toISOString()}>
							{formatDate(todayIso(job.startedAt))}
						</time>
						<div className="min-w-0 wrap-anywhere">
							<p className="text-sm font-medium">{job.plate ?? "No plate recorded"}</p>
							<p className={cn("text-xs", job.outcome === "failed" && "text-late")}>
								{printFacts(job)}
							</p>
							<p className="text-xs text-ticket-foreground/70">
								{printSetupText(job, nozzles.data, beds.data)}
							</p>
						</div>
						<p className="text-sm">
							{job.minutes === undefined ? "—" : formatMinutes(job.minutes)}
						</p>
					</li>
				))}
			</ul>
			{hidden > 0 && (
				<Button variant="outline" className="w-fit" onClick={() => setShowAll(true)}>
					Show {hidden} older
				</Button>
			)}
		</Panel>
	)
}
