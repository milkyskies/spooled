import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { runningPrint } from "@/features/prints/running-print"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"

export function RunningRow() {
	// The list must show while the printer's status loads or fails, so this never suspends.
	const status = useQuery(getPrinterStatusQueryOptions())

	if (!status.isSuccess) return null

	const running = runningPrint(status.data)

	if (!running) return null

	return (
		<Link
			to="/"
			className="flex min-h-14 max-w-3xl items-center gap-3 tile px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
		>
			<span className="min-w-0 flex-1">
				<span className="block type-heading wrap-anywhere">{running.name}</span>
				<span className="block text-sm font-medium text-live">{running.label}</span>
				{running.fault && (
					<span className="block text-sm font-medium text-late wrap-anywhere">{running.fault}</span>
				)}
			</span>
			<span className="shrink-0 text-right">
				<span className="block type-heading">{running.progress}</span>
				<span className="block text-sm">{running.left}</span>
			</span>
		</Link>
	)
}
