import { useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { mismatchText } from "@/features/printer/slot-mismatch-wording"
import {
	type SlotPrinterState,
	type SlotTile,
	slotPrinterState,
	slotTiles,
} from "@/features/printer/slot-state"
import { Panel } from "@/features/shared/components/panel"
import { useStudio } from "@/features/shared/use-studio"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import type { NozzlePosition } from "@/models/printer-status"
import type { Spool } from "@/models/spool"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getSlotMismatchesQueryOptions } from "@/services/api/printer-slot/get-slot-mismatches-query-options"
import { getColourNamesQueryOptions } from "@/services/api/spool/get-colour-names-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"
import { AmsHumidity } from "./ams-humidity"
import { SlotSheet } from "./slot-sheet"
import { SlotFailure, StateLine } from "./slot-state-view"

const lowGrams = 150

const nozzleNames: Record<NozzlePosition, string> = {
	"left-nozzle": "Left nozzle",
	"right-nozzle": "Right nozzle",
}

// Everything one tile shows, gathered from the slot list, the spools and the printer's report.
export interface TileView {
	readonly tile: SlotTile
	readonly slot: PrinterSlot | undefined
	readonly spool: Spool | undefined
	readonly filament: Filament | undefined
	readonly label: string
	readonly colourHex: string | undefined
	readonly nozzle: NozzlePosition | undefined
	readonly state: SlotPrinterState
	readonly mismatch: string | undefined
}

const labelOf = (
	slot: PrinterSlot | undefined,
	filament: Filament | undefined,
	colourName: string | undefined,
) => {
	if (filament !== undefined) return filament.name

	if (slot?.assignment === "asked") return "Which spool?"

	if (slot?.reportedMaterial !== undefined)
		return colourName === undefined
			? slot.reportedMaterial
			: `${colourName} ${slot.reportedMaterial}`

	return "Empty"
}

const useTileViews = () => {
	const [slots, spools, filaments, colourNames, mismatches, status] = useSuspenseQueries({
		queries: [
			getPrinterSlotsQueryOptions(),
			getSpoolsQueryOptions(),
			getFilamentsQueryOptions(),
			getColourNamesQueryOptions(),
			getSlotMismatchesQueryOptions(),
			getPrinterStatusQueryOptions(),
		],
	})
	const studio = useStudio()
	const slotsByName = new Map(slots.data.map((slot) => [slot.slot, slot]))
	const spoolsById = new Map(spools.data.map((spool) => [spool.id, spool]))
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))
	const mismatchesBySlot = new Map(mismatches.data.map((mismatch) => [mismatch.slot, mismatch]))

	const views = slotTiles(slots.data).map((tile): TileView => {
		const slot = slotsByName.get(tile.name)
		const spool = slot?.spoolId === undefined ? undefined : spoolsById.get(slot.spoolId)
		const filament =
			slot?.filamentKey === undefined ? undefined : filamentsByKey.get(slot.filamentKey)
		const write = tile.studio === undefined ? undefined : studio.writeOf(tile.studio)
		const mismatch = mismatchesBySlot.get(tile.name)

		return {
			tile,
			slot,
			spool,
			filament,
			label: labelOf(slot, filament, colourNames.data.slots.get(tile.name)),
			colourHex: filament?.colourHex ?? slot?.reportedColourHex,
			nozzle: status.data.feeds.find((feed) => feed.slot === tile.name)?.nozzle,
			state: slotPrinterState({
				slot,
				filament,
				write: write?.job,
				sending: write?.sending ?? false,
			}),
			mismatch: mismatch === undefined ? undefined : mismatchText(mismatch),
		}
	})

	return { views, status: status.data, studio }
}

interface TileButtonProps {
	view: TileView
	onOpen: () => void
}

function TileButton(props: TileButtonProps) {
	const { view } = props
	const low = view.spool !== undefined && view.spool.remainingGrams < lowGrams
	const empty = view.label === "Empty"

	return (
		<button
			type="button"
			aria-label={`${view.tile.title}: ${view.label}`}
			className="flex min-h-40 w-full min-w-0 flex-col gap-1.5 rounded-lg border bg-card p-2.5 text-left active:bg-muted"
			onClick={props.onOpen}
		>
			<span className="flex items-baseline justify-between gap-2">
				<span className="type-title">{view.tile.title}</span>
				{view.spool !== undefined && (
					<span className={cn("text-sm font-medium", low && "text-late")}>
						{Math.round(view.spool.remainingGrams)} g
					</span>
				)}
			</span>
			<span
				aria-hidden
				className={cn(
					"h-10 w-full rounded-md border border-foreground/20",
					empty && "border-dashed bg-transparent",
				)}
				style={
					empty
						? undefined
						: { background: swatchBackground(view.colourHex, view.filament?.speckleColourHex) }
				}
			/>
			<span
				className={cn(
					"line-clamp-2 text-sm leading-snug font-medium break-words",
					empty && "text-muted-foreground",
				)}
			>
				{view.label}
			</span>
			{view.nozzle !== undefined && (
				<span className="text-xs text-muted-foreground">{nozzleNames[view.nozzle]}</span>
			)}
			{view.slot?.checking === true && (
				<span className="text-xs text-muted-foreground">Checking</span>
			)}
			{view.mismatch !== undefined && (
				<span className="text-xs leading-snug break-words text-late">{view.mismatch}</span>
			)}
			<span className="mt-auto">
				<StateLine state={view.state} />
			</span>
		</button>
	)
}

export function AmsPanel() {
	const { views, status, studio } = useTileViews()
	const [open, setOpen] = useState<string | undefined>(undefined)
	const ams = views.filter((view) => view.tile.name.startsWith("ams"))
	const holders = views.filter((view) => !view.tile.name.startsWith("ams"))
	const openView = views.find((view) => view.tile.name === open)
	const failures = views.flatMap((view) =>
		view.state.kind === "failed" ? [{ view, state: view.state }] : [],
	)

	return (
		<Panel title="AMS">
			<ul aria-label="AMS slots" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{ams.map((view) => (
					<li key={view.tile.name} className="min-w-0">
						<TileButton view={view} onOpen={() => setOpen(view.tile.name)} />
					</li>
				))}
			</ul>
			<ul aria-label="External holders" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
				{holders.map((view) => (
					<li key={view.tile.name} className="min-w-0">
						<TileButton view={view} onOpen={() => setOpen(view.tile.name)} />
					</li>
				))}
			</ul>
			{failures.map(({ view, state }) => (
				<SlotFailure
					key={view.tile.name}
					title={view.tile.title}
					failure={state.failure}
					onRetry={
						state.retry && view.tile.studio !== undefined
							? studio.retryOf({ kind: "slot-set", slot: view.tile.studio })
							: undefined
					}
				/>
			))}
			<AmsHumidity status={status} />
			{openView !== undefined && (
				<SlotSheet view={openView} status={status} onClose={() => setOpen(undefined)} />
			)}
		</Panel>
	)
}
