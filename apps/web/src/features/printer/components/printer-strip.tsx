import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { plateLine, stateLabel, stateTone } from "@/features/now/printer-state-wording"
import { printEndWording } from "@/features/printer/print-end"
import { formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { ProgressBar } from "./printer-rail"

// The rail folded into one line for a narrow screen. A tap opens the Printer tab.
export function PrinterStrip() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())
	const progress = status.progressPercent
	const end = printEndWording(status)

	return (
		<Link
			to="/printer"
			aria-label="Printer, open the Printer tab"
			className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-1"
		>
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
		</Link>
	)
}
