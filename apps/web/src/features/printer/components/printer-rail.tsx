import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useLocation } from "@tanstack/react-router"
import { Check } from "lucide-react"
import { BedPlatePicture } from "@/features/now/components/bed-plate-picture"
import { PlateClearanceLine } from "@/features/now/components/plate-clearance-line"
import { PrintOnBed } from "@/features/now/components/print-on-bed"
import { PrinterCamera } from "@/features/now/components/printer-camera"
import { PrinterControls } from "@/features/now/components/printer-controls"
import { PrinterFaults } from "@/features/now/components/printer-faults"
import { PrinterReady } from "@/features/now/components/printer-ready"
import { PrintingWarning } from "@/features/now/components/printing-warning"
import { plateLine, stageLine, stateLabel, stateTone } from "@/features/now/printer-state-wording"
import { printEndWording } from "@/features/printer/print-end"
import { useRailView } from "@/features/printer/use-rail-view"
import { lowGrams, type TileView, useTileViews } from "@/features/printer/use-tile-views"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { SlotWarning } from "@/features/shared/components/slot-warning"
import { formatAge, formatMinutes } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { PrinterStatus } from "@/models/printer-status"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"

interface ProgressBarProps {
	percent: number
	className?: string
}

export function ProgressBar(props: ProgressBarProps) {
	return (
		<div
			className={cn("h-1.5 w-full overflow-hidden rounded-sm bg-muted", props.className)}
			role="progressbar"
			aria-valuenow={props.percent}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-label="Print progress"
		>
			<div className="h-full bg-live" style={{ width: `${props.percent}%` }} />
		</div>
	)
}

interface RailStateProps {
	status: PrinterStatus
}

function RailState(props: RailStateProps) {
	const status = props.status
	const progress = status.progressPercent
	const stage = stageLine(status)
	const end = printEndWording(status)

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-baseline justify-between gap-2">
				<p className={cn("type-large", stateTone[status.state])}>{stateLabel[status.state]}</p>
				{progress !== undefined && <p className="type-large">{progress}%</p>}
			</div>
			<div className="flex items-center gap-3">
				<BedPlatePicture status={status} size="rail" />
				<p className="min-w-0 truncate text-sm" title={status.plate}>
					{plateLine(status)}
				</p>
			</div>
			{stage !== undefined && <p className="text-xs font-medium">{stage}</p>}
			{progress !== undefined && <ProgressBar percent={progress} />}
			{status.remainingMinutes !== undefined && (
				<p className="text-sm text-muted-foreground">
					{formatMinutes(status.remainingMinutes)} left
					{end === undefined ? "" : ` · ${end}`}
					{status.layer === undefined
						? ""
						: ` · layer ${status.layer} / ${status.totalLayers ?? "?"}`}
				</p>
			)}
		</div>
	)
}

interface SlotChipProps {
	view: TileView
}

function SlotChip(props: SlotChipProps) {
	const { view } = props
	const empty = view.label === "Empty"
	const low = view.spool !== undefined && view.spool.remainingGrams < lowGrams
	const confirmed = view.state.kind === "set"

	return (
		<li
			className="flex min-w-0 flex-col items-center gap-1"
			title={`${view.tile.title}: ${view.label}`}
		>
			<span
				aria-hidden
				className={cn(
					"relative h-7 w-full rounded-sm border border-swatch-edge",
					empty && "border-dashed",
				)}
				style={
					empty
						? undefined
						: { background: swatchBackground(view.colourHex, view.filament?.speckleColourHex) }
				}
			>
				{confirmed && (
					<Check className="absolute -top-1.5 -right-1.5 size-3.5 rounded-full bg-background p-px text-live" />
				)}
			</span>
			<span className="text-xs font-medium">{view.tile.title}</span>
			<span className={cn("text-xs text-muted-foreground", low && "font-medium text-late")}>
				{view.spool === undefined ? "—" : `${Math.round(view.spool.remainingGrams)} g`}
			</span>
			<span className="sr-only">
				{view.label}
				{confirmed ? ", on printer" : ""}
			</span>
		</li>
	)
}

function RailSlots() {
	const { views } = useTileViews()

	return (
		<Link
			to="/printer"
			aria-label="AMS slots, open the Printer tab"
			className="block rounded-md p-1 -m-1 hover:bg-muted"
		>
			<ul className="grid grid-cols-5 gap-1.5">
				{views.map((view) => (
					<SlotChip key={view.tile.name} view={view} />
				))}
			</ul>
		</Link>
	)
}

function RailPrinter() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())
	const view = useRailView(status)

	return (
		<div className="flex flex-col gap-4">
			{view.kind === "on-bed" && (
				<PrintOnBed status={status} view={view} size="rail" headlineClassName="type-large" />
			)}
			{view.kind === "ready" && <PrinterReady last={view.last} headlineClassName="type-large" />}
			{(view.kind === "running" || view.kind === "offline") && <RailState status={status} />}
			<PrinterFaults status={status} />
			<PrinterCamera connected={status.connected} thumbnail />
			<PrinterControls status={status} />
			{view.kind !== "on-bed" && <PlateClearanceLine printer={status.state} />}
			<SlotWarning lines={status.slotLines} />
			<PrintingWarning />
		</div>
	)
}

function RailHeading() {
	const { data: status } = useSuspenseQuery(getPrinterStatusQueryOptions())

	return (
		<header className="flex items-baseline justify-between gap-2 border-b pb-1">
			<Link to="/printer" className="type-heading hover:underline">
				Printer
			</Link>
			<span className="text-xs text-muted-foreground">
				{status.updatedAt ? `report ${formatAge(status.updatedAt)}` : "no report yet"}
			</span>
		</header>
	)
}

// The printer at a glance on every desktop page, after Bambu Studio's Device tab: what prints, the camera, the print buttons and the spools.
export function PrinterRail() {
	// The Printer tab draws every slot as a tile to act on, so the chips would show the same spools twice.
	const onPrinterTab = useLocation({ select: (location) => location.pathname === "/printer" })

	return (
		<section aria-label="Printer" className="flex flex-col gap-4 p-4">
			<PanelBoundary>
				<RailHeading />
				<RailPrinter />
			</PanelBoundary>
			{!onPrinterTab && (
				<PanelBoundary>
					<section aria-label="AMS" className="flex flex-col gap-2">
						<h2 className="type-heading border-b pb-1">AMS</h2>
						<RailSlots />
					</section>
				</PanelBoundary>
			)}
		</section>
	)
}
