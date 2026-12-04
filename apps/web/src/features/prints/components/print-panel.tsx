import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Option } from "effect"
import { Maximize2, X } from "lucide-react"
import { PrintDetails } from "@/features/prints/components/print-sheet"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Button } from "@/features/shared/ui/button"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"

interface PrintPanelProps {
	id: string
	onClose: () => void
}

function PrintPanelBody(props: PrintPanelProps) {
	const { data: found } = useSuspenseQuery(getPrintJobQueryOptions(props.id))

	return Option.match(found, {
		onNone: () => <p className="text-sm">No such print</p>,
		onSome: (job) => <PrintDetails job={job} />,
	})
}

// The selected print beside the table, with everything its own page shows. Edits happen here in place.
export function PrintPanel(props: PrintPanelProps) {
	return (
		<aside
			aria-label="Print"
			className="@container flex flex-col gap-4 border-l pl-6 lg:sticky lg:top-0 lg:max-h-dvh lg:overflow-y-auto lg:pt-1 lg:pb-6"
		>
			<div className="flex items-center justify-end gap-1">
				<Link
					to="/prints/$id"
					params={{ id: props.id }}
					className="flex min-h-8 items-center gap-1.5 px-2 text-sm font-medium hover:underline"
				>
					<Maximize2 aria-hidden className="size-4" />
					Full page
				</Link>
				<Button variant="ghost" size="icon" aria-label="Close the print" onClick={props.onClose}>
					<X aria-hidden />
				</Button>
			</div>
			<PanelBoundary key={props.id}>
				<PrintPanelBody {...props} />
			</PanelBoundary>
		</aside>
	)
}
