import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { lowGrams, type TileView, useTileViews } from "@/features/printer/use-tile-views"
import { Panel } from "@/features/shared/components/panel"
import { slotsUsed } from "@/features/shared/slot-lines"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { NozzlePosition } from "@/models/printer-status"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"
import { AmsHumidity } from "./ams-humidity"
import { NextPrint } from "./next-print"
import { SlotSheet } from "./slot-sheet"
import { SlotFailure, StateLine } from "./slot-state-view"

const nozzleNames: Record<NozzlePosition, string> = {
	"left-nozzle": "Left nozzle",
	"right-nozzle": "Right nozzle",
}

interface TileButtonProps {
	view: TileView
	selected: boolean
	next: boolean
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
			aria-expanded={props.selected}
			className={cn(
				"flex h-full min-h-40 w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-lg border bg-card p-2.5 text-left transition-colors hover:border-foreground/40 hover:bg-muted/60 active:bg-muted lg:p-3",
				props.selected && "border-accent ring-2 ring-accent",
			)}
			onClick={props.onOpen}
		>
			<span className="flex items-baseline justify-between gap-2">
				<span className="flex flex-col">
					<span className="type-title">{view.tile.title}</span>
					{props.next && <span className="text-xs font-medium text-accent">next print</span>}
				</span>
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

interface TileListProps {
	label: string
	views: ReadonlyArray<TileView>
	open: string | undefined
	next: ReadonlySet<string>
	onOpen: (name: string) => void
}

// Tailwind sees only whole class names, so each count of tiles has its own.
const growByTiles: Readonly<Record<number, string>> = {
	1: "lg:flex-[1_1_0%]",
	2: "lg:flex-[2_1_0%]",
	3: "lg:flex-[3_1_0%]",
	4: "lg:flex-[4_1_0%]",
}

// Two tiles a row on a phone. On a desktop every tile stands in one row as in Studio's Device tab, so each list grows by its number of tiles and all tiles keep one width.
function TileList(props: TileListProps) {
	return (
		<ul
			aria-label={props.label}
			className={cn(
				"grid grid-cols-2 gap-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none lg:gap-3",
				growByTiles[props.views.length],
			)}
		>
			{props.views.map((view) => (
				<li key={view.tile.name} className="min-w-0">
					<TileButton
						view={view}
						selected={props.open === view.tile.name}
						next={props.next.has(view.tile.name)}
						onOpen={() => props.onOpen(view.tile.name)}
					/>
				</li>
			))}
		</ul>
	)
}

export function AmsPanel() {
	const { views, status, studio } = useTileViews()
	const { data: queue } = useSuspenseQuery(getQueueQueryOptions())
	const next = queue.find((entry) => entry.status === "queued")
	const nextSlots = slotsUsed(next?.slotLines ?? [])
	const [open, setOpen] = useState<string | undefined>(undefined)
	const ams = views.filter((view) => view.tile.name.startsWith("ams"))
	const holders = views.filter((view) => !view.tile.name.startsWith("ams"))
	const openView = views.find((view) => view.tile.name === open)
	const failures = views.flatMap((view) =>
		view.state.kind === "failed" ? [{ view, state: view.state }] : [],
	)

	return (
		<Panel title="AMS">
			{next !== undefined && <NextPrint entry={next} />}
			<div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
				<TileList label="AMS slots" views={ams} open={open} next={nextSlots} onOpen={setOpen} />
				<TileList
					label="External holders"
					views={holders}
					open={open}
					next={nextSlots}
					onOpen={setOpen}
				/>
			</div>
			<div className="grid gap-2 lg:grid-cols-2">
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
			</div>
			<AmsHumidity status={status} />
			{openView !== undefined && (
				<SlotSheet view={openView} status={status} onClose={() => setOpen(undefined)} />
			)}
		</Panel>
	)
}
