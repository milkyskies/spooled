import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { plateLine, stateLabel, stateTone } from "@/features/now/printer-state-wording"
import { printEndWording } from "@/features/printer/print-end"
import type { RailView } from "@/features/printer/rail-view"
import { useRailView } from "@/features/printer/use-rail-view"
import { formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrinterStatus } from "@/models/printer-status"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { ProgressBar } from "./printer-rail"

interface StripLineProps {
	status: PrinterStatus
	view: RailView
}

function StripLine(props: StripLineProps) {
	const { status, view } = props
	const progress = status.progressPercent
	const end = printEndWording(status)

	switch (view.kind) {
		case "on-bed":
			return (
				<span className="flex min-w-0 items-baseline gap-2 text-sm">
					<span className={cn("shrink-0 font-medium", view.failed ? "text-late" : "text-live")}>
						{view.headline}
					</span>
					<span className="min-w-0 flex-1 truncate">{view.onBed}</span>
				</span>
			)
		case "ready":
			return (
				<span className="flex min-w-0 items-baseline gap-2 text-sm">
					<span className="shrink-0 font-medium">Ready</span>
					{view.last !== undefined && (
						<span className="min-w-0 flex-1 truncate text-muted-foreground">{view.last.text}</span>
					)}
				</span>
			)
		case "running":
		case "offline":
			return (
				<>
					<span className="flex min-w-0 items-baseline gap-2 text-sm">
						<span className={cn("shrink-0 font-medium", stateTone[status.state])}>
							{stateLabel[status.state]}
						</span>
						<span className="min-w-0 flex-1 truncate">{plateLine(status)}</span>
						{progress !== undefined && <span className="shrink-0 font-medium">{progress}%</span>}
						{status.remainingMinutes !== undefined && (
							<span className="shrink-0 text-muted-foreground">
								{formatMinutes(status.remainingMinutes)}
								{end === undefined ? "" : ` · ${end}`}
							</span>
						)}
					</span>
					{progress !== undefined && <ProgressBar percent={progress} className="h-1" />}
				</>
			)
		default: {
			const _exhaustive: never = view
			return _exhaustive
		}
	}
}

// The rail folded into one line for a narrow screen. A tap opens the Printer tab.
export function PrinterStrip() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())
	const view = useRailView(status)

	return (
		<Link
			to="/printer"
			aria-label="Printer, open the Printer tab"
			className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1"
		>
			<StripLine status={status} view={view} />
		</Link>
	)
}
