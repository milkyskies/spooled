import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Option } from "effect"
import { Maximize2 } from "lucide-react"
import { PrintDetails } from "@/features/prints/components/print-sheet"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { buttonVariants } from "@/features/shared/ui/button"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"

interface PrintPanelProps {
	id: string
	onClose: () => void
}

// The selected print beside the table, with everything its own page shows. Edits happen here in place.
export function PrintPanel(props: PrintPanelProps) {
	const { data: found } = useSuspenseQuery(getPrintJobQueryOptions(props.id))

	return Option.match(found, {
		onNone: () => (
			<DetailPanel label="Print" title="No such print" onClose={props.onClose}>
				<p className="p-3 text-sm">No print has this id.</p>
			</DetailPanel>
		),
		onSome: (job) => (
			<DetailPanel
				label={job.title}
				title={<h2 className="type-title wrap-anywhere">{job.title}</h2>}
				actions={
					<Link
						to="/prints/$id"
						params={{ id: job.id }}
						aria-label="Open the full page"
						title="Open the full page"
						className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
					>
						<Maximize2 aria-hidden />
					</Link>
				}
				onClose={props.onClose}
			>
				<div className="@container p-3">
					<PrintDetails job={job} hideName />
				</div>
			</DetailPanel>
		),
	})
}
