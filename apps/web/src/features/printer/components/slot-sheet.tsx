import { useQuery, useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { pendingCommand, pendingWords } from "@/features/now/printer-control-wording"
import {
	failedFeed,
	feedBlocked,
	feedLine,
	loadedOn,
	pendingFeed,
	unloadLabel,
	unloadQuestion,
} from "@/features/printer/slot-feed-wording"
import type { TileView } from "@/features/printer/use-tile-views"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { useStudio } from "@/features/shared/use-studio"
import { swatchBackground } from "@/lib/swatch-background"
import { canRetry, failureText } from "@/models/failure"
import { slotDisplayName } from "@/models/printer-slot"
import type { PrinterStatus } from "@/models/printer-status"
import type { StudioSlot } from "@/models/studio-job"
import { failureOfError } from "@/services/api/api-failure"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterControlQueryOptions } from "@/services/api/printer/get-printer-control-query-options"
import { useSendPrinterCommand } from "@/services/api/printer/use-send-printer-command"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { useLoadSpool } from "@/services/api/printer-slot/use-load-spool"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"
import { SlotPanel } from "./slot-panel"
import { SlotFailure, StateLine } from "./slot-state-view"

interface SlotSheetProps {
	view: TileView
	status: PrinterStatus
	onClose: () => void
}

export function SlotSheet(props: SlotSheetProps) {
	const { view } = props
	const studio = useStudio()

	return (
		<SlotPanel label={`${view.tile.title}: ${view.label}`} onClose={props.onClose}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h3 className="type-heading">{view.tile.title}</h3>
					<p className="text-sm break-words text-muted-foreground">{view.label}</p>
				</div>
				<Button
					variant="outline"
					autoFocus
					className="h-12 shrink-0 px-5 text-base lg:h-9 lg:px-3 lg:text-sm"
					onClick={props.onClose}
				>
					Close
				</Button>
			</div>
			<StateLine state={view.state} />
			{view.state.kind === "failed" && (
				<SlotFailure
					failure={view.state.failure}
					onRetry={
						view.state.retry && view.tile.studio !== undefined
							? studio.retryOf({ kind: "slot-set", slot: view.tile.studio })
							: undefined
					}
				/>
			)}
			{view.tile.studio !== undefined && <SlotFeed slot={view.tile.studio} status={props.status} />}
			<SpoolPicker view={view} onPicked={props.onClose} />
		</SlotPanel>
	)
}

interface SlotFeedProps {
	slot: StudioSlot
	status: PrinterStatus
}

// Only Unload is offered: a print loads the slot it needs by itself. An assistant may still load a slot, and its command shows here while it runs or after it failed.
export function SlotFeed(props: SlotFeedProps) {
	// The sheet must open while control loads or fails, so this never suspends.
	const { data: control } = useQuery(getPrinterControlQueryOptions())
	const send = useSendPrinterCommand()
	const [asking, setAsking] = useState(false)
	const loaded = loadedOn(props.status.feeds, props.slot) !== undefined
	const blocked = feedBlocked(props.status.state, control?.setUp ?? false)
	const busy = pendingCommand(control) !== undefined || send.isPending
	const pending = pendingFeed(control, props.slot)
	const failed = busy ? undefined : failedFeed(control, props.slot)
	const retry = failed?.order.kind === "slot-unload" ? failed.order : undefined

	const unload = () => {
		setAsking(false)
		send.mutate({ kind: "slot-unload", slot: props.slot })
	}

	return (
		<section aria-label="Unload" className="flex flex-col gap-2">
			<p className="text-sm text-muted-foreground">{feedLine(props.status.feeds, props.slot)}</p>
			{loaded && (
				<Button
					variant="outline"
					className="h-14 w-full text-base lg:h-10 lg:text-sm"
					disabled={blocked !== undefined || busy}
					onClick={() => setAsking(true)}
				>
					{pending === undefined ? unloadLabel(props.slot) : pendingWords(pending)}
				</Button>
			)}
			{!loaded && pending !== undefined && (
				<p role="status" className="text-sm text-muted-foreground">
					{pendingWords(pending)}
				</p>
			)}
			{loaded && blocked !== undefined && (
				<p className="text-sm text-muted-foreground">{blocked}</p>
			)}
			{asking && (
				<div
					role="alertdialog"
					aria-label={unloadLabel(props.slot)}
					className="flex flex-col gap-2"
				>
					<p className="text-sm">{unloadQuestion(props.slot)}</p>
					<div className="grid grid-cols-2 gap-2">
						<Button className="h-14 text-base lg:h-10 lg:text-sm" onClick={() => setAsking(false)}>
							Cancel
						</Button>
						<Button
							variant="outline"
							className="h-14 text-base lg:h-10 lg:text-sm"
							onClick={unload}
						>
							{unloadLabel(props.slot)}
						</Button>
					</div>
				</div>
			)}
			{failed?.error !== undefined && (
				<div role="alert" className="flex flex-col gap-1 text-sm text-late">
					<p className="font-medium">{failed.error.message}</p>
					{failed.error.fix !== undefined && <p>{failed.error.fix}</p>}
					{canRetry(failed.error) && retry !== undefined && blocked === undefined && (
						<Button
							variant="outline"
							className="h-14 w-full text-base lg:h-10 lg:text-sm"
							onClick={() => send.mutate(retry)}
						>
							Retry
						</Button>
					)}
				</div>
			)}
			{send.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(send.error))}
				</p>
			)}
		</section>
	)
}

interface SpoolPickerProps {
	view: TileView
	onPicked: () => void
}

// Every spool with filament left, the one in this slot first, so the owner picks the spool now in the slot.
function SpoolPicker(props: SpoolPickerProps) {
	const [spools, filaments, slots] = useSuspenseQueries({
		queries: [getSpoolsQueryOptions(), getFilamentsQueryOptions(), getPrinterSlotsQueryOptions()],
	})
	const load = useLoadSpool()
	const here = props.view.spool?.id
	const filamentsByKey = new Map(filaments.data.map((filament) => [filament.key, filament]))
	const slotOf = new Map(
		slots.data.flatMap((slot) => (slot.spoolId === undefined ? [] : [[slot.spoolId, slot.slot]])),
	)
	const choices = spools.data
		.filter((spool) => spool.status !== "empty" || spool.id === here)
		.map((spool) => ({ spool, filament: filamentsByKey.get(spool.filamentKey) }))
		.toSorted((a, b) => {
			if (a.spool.id === here) return -1

			if (b.spool.id === here) return 1

			return (a.filament?.name ?? a.spool.filamentKey).localeCompare(
				b.filament?.name ?? b.spool.filamentKey,
			)
		})

	const pick = (spoolId: string) =>
		load.mutate({ slot: props.view.tile.name, spoolId }, { onSuccess: props.onPicked })

	return (
		<section aria-label="Change spool" className="flex flex-col gap-2">
			<h4 className="text-sm font-medium">Change spool</h4>
			{load.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The slot was not saved", load.error)}
				</p>
			)}
			<ul className="flex flex-col gap-2">
				{choices.map(({ spool, filament }) => {
					const elsewhere = slotOf.get(spool.id)

					return (
						<li key={spool.id}>
							<Button
								variant="outline"
								className="h-auto min-h-14 w-full cursor-pointer justify-start gap-3 py-2 text-left text-base whitespace-normal lg:min-h-11 lg:py-1.5 lg:text-sm"
								disabled={spool.id === here || load.isPending}
								onClick={() => pick(spool.id)}
							>
								<span
									aria-hidden
									className="size-8 shrink-0 rounded-md lg:size-6 border border-foreground/20"
									style={{
										background: swatchBackground(filament?.colourHex, filament?.speckleColourHex),
									}}
								/>
								<span className="flex min-w-0 flex-1 flex-col">
									<span className="break-words">{filament?.name ?? spool.filamentKey}</span>
									<span className="text-xs text-muted-foreground">
										{Math.round(spool.remainingGrams)} g
										{spool.id === here
											? " · in this slot"
											: elsewhere === undefined
												? ""
												: ` · in ${slotDisplayName(elsewhere)}`}
									</span>
								</span>
							</Button>
						</li>
					)
				})}
			</ul>
		</section>
	)
}
