import { useSuspenseQuery } from "@tanstack/react-query"
import { plateLine, stageLine, stateLabel, stateTone } from "@/features/now/printer-state-wording"
import { printEndWording } from "@/features/printer/print-end"
import { useRailView } from "@/features/printer/use-rail-view"
import { Panel } from "@/features/shared/components/panel"
import { SlotWarning } from "@/features/shared/components/slot-warning"
import { formatAge, formatClock, formatMinutes } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PrinterStatus } from "@/models/printer-status"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { BedPlatePicture } from "./bed-plate-picture"
import { PlateClearanceLine } from "./plate-clearance-line"
import { PrintOnBed } from "./print-on-bed"
import { PrinterCamera } from "./printer-camera"
import { PrinterControls } from "./printer-controls"
import { PrinterFaults } from "./printer-faults"
import { PrinterReady } from "./printer-ready"
import { PrintingWarning } from "./printing-warning"

interface ReadingProps {
	label: string
	value: string
	note?: string | undefined
}

function Reading(props: ReadingProps) {
	return (
		<div className="flex flex-col">
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd className="type-title">{props.value}</dd>
			{props.note !== undefined && <dd className="text-xs text-muted-foreground">{props.note}</dd>}
		</div>
	)
}

interface PrinterBodyProps {
	status: PrinterStatus
}

function PrinterBody(props: PrinterBodyProps) {
	const status = props.status
	const progress = status.progressPercent
	const stage = stageLine(status)

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-end justify-between gap-3">
				<div className="flex min-w-0 items-end gap-3">
					<BedPlatePicture status={status} size="card" />
					<div className="min-w-0">
						<p className={cn("type-figure", stateTone[status.state])}>{stateLabel[status.state]}</p>
						<p className="mt-1 truncate text-sm">{plateLine(status)}</p>
						{stage !== undefined && <p className="mt-1 text-sm font-medium">{stage}</p>}
					</div>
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
					note={printEndWording(status)}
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

export function PrintingNow() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())
	const view = useRailView(status)

	return (
		<Panel
			title={view.kind === "running" ? "Printing now" : "Printer"}
			aside={status.updatedAt ? `report ${formatAge(status.updatedAt)}` : "no report yet"}
		>
			<div className="flex flex-col gap-4 tile p-4">
				{view.kind === "on-bed" && (
					<PrintOnBed status={status} view={view} size="card" headlineClassName="type-figure" />
				)}
				{view.kind === "ready" && <PrinterReady last={view.last} headlineClassName="type-figure" />}
				{(view.kind === "running" || view.kind === "offline") && <PrinterBody status={status} />}
				<PrinterControls status={status} />
				{view.kind !== "on-bed" && <PlateClearanceLine printer={status.state} />}
				<PrinterCamera connected={status.connected} />
				<SlotWarning lines={status.slotLines} />
				<PrinterFaults status={status} />
				<PrintingWarning />
			</div>
		</Panel>
	)
}
