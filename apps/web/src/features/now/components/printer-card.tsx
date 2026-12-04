import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Panel } from "@/features/shared/components/panel"
import { SlotWarning } from "@/features/shared/components/slot-warning"
import { formatAge, formatClock, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrinterState, PrinterStatus } from "@/models/printer-status"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { PlateClearanceLine } from "./plate-clearance-line"
import { PrinterCamera } from "./printer-camera"
import { PrinterControls } from "./printer-controls"
import { PrinterFaults } from "./printer-faults"
import { PrintingWarning } from "./printing-warning"

const stateLabel: Record<PrinterState, string> = {
	offline: "Offline",
	idle: "Idle",
	printing: "Printing",
	paused: "Paused",
	finished: "Finished",
	failed: "Failed",
}

const stateTone: Record<PrinterState, string> = {
	offline: "text-muted-foreground",
	idle: "text-foreground",
	printing: "text-live",
	paused: "text-foreground",
	finished: "text-live",
	failed: "text-late",
}

interface ReadingProps {
	label: string
	value: string
}

function Reading(props: ReadingProps) {
	return (
		<div className="flex flex-col">
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd className="type-title">{props.value}</dd>
		</div>
	)
}

interface PrinterBodyProps {
	status: PrinterStatus
}

function PrinterBody(props: PrinterBodyProps) {
	const status = props.status
	const progress = status.progressPercent

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-end justify-between gap-3">
				<div className="min-w-0">
					<p className={cn("type-figure", stateTone[status.state])}>{stateLabel[status.state]}</p>
					<p className="mt-1 truncate text-sm">
						{status.plate ??
							(status.connected ? "No plate on the bed" : "No report from the printer")}
					</p>
					{status.stage !== undefined && status.stage !== stateLabel[status.state] && (
						<p className="mt-1 text-sm font-medium">{status.stage}</p>
					)}
				</div>
				{progress !== undefined && <p className="type-figure">{progress}%</p>}
			</div>
			{progress !== undefined && (
				<div
					className="h-3 w-full overflow-hidden rounded-sm bg-muted"
					role="progressbar"
					aria-valuenow={progress}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-label="Print progress"
				>
					<div className="h-full bg-live" style={{ width: `${progress}%` }} />
				</div>
			)}
			<dl className="grid grid-cols-3 gap-2">
				<Reading
					label="Left"
					value={
						status.remainingMinutes === undefined ? "—" : formatMinutes(status.remainingMinutes)
					}
				/>
				<Reading
					label="Layer"
					value={
						status.layer === undefined ? "—" : `${status.layer} / ${status.totalLayers ?? "?"}`
					}
				/>
				<Reading label="Started" value={status.startedAt ? formatClock(status.startedAt) : "—"} />
			</dl>
		</div>
	)
}

export function PrinterCard() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())

	return (
		<Panel
			title="Printer"
			aside={status.updatedAt ? `report ${formatAge(status.updatedAt)}` : "no report yet"}
		>
			<div className="flex flex-col gap-4 tile p-4">
				<PrinterBody status={status} />
				<PrinterControls status={status} />
				<PlateClearanceLine printer={status.state} />
				<PrinterCamera connected={status.connected} />
				<SlotWarning lines={status.slotLines} />
				<PrinterFaults status={status} />
				<PrintingWarning />
				<Link to="/printer" className="flex min-h-11 items-center text-sm font-medium underline">
					Slots, temperatures and speed are on the Printer tab
				</Link>
			</div>
		</Panel>
	)
}
