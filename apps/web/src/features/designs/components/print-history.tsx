import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import {
	printFacts,
	printGramsText,
	printMinutesText,
	printSetupText,
} from "@/features/shared/print-wording"
import { Button } from "@/features/shared/ui/button"
import { formatDate, todayIso } from "@/lib/format"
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
			<ul className="max-w-xl divide-y overflow-hidden tile">
				{shown.map((job) => (
					<li key={job.id}>
						<Link
							to="/prints/$id"
							params={{ id: job.id }}
							className="grid grid-cols-[4rem_minmax(0,1fr)_auto] gap-x-3 px-3 py-2 -outline-offset-2 hover:bg-muted"
						>
							<time className="text-sm" dateTime={job.startedAt.toISOString()}>
								{formatDate(todayIso(job.startedAt))}
							</time>
							<span className="min-w-0 wrap-anywhere">
								<span className="block text-sm font-medium">{job.title}</span>
								<span className={cn("block text-xs", job.outcome === "failed" && "text-late")}>
									{printFacts(job)}
								</span>
								<span className="block text-xs text-muted-foreground">
									{printSetupText(job, nozzles.data, beds.data)}
								</span>
							</span>
							<span className="text-right text-sm">
								<span className="block">{printMinutesText(job.minutes)}</span>
								<span className={cn("block", job.grams === undefined && "text-muted-foreground")}>
									{printGramsText(job)}
								</span>
							</span>
						</Link>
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
