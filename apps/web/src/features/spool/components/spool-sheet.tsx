import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { StudioButton } from "@/features/shared/components/studio-button"
import { problemText } from "@/features/shared/problem-text"
import { pendingWords, slotTitle } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"
import { useStudio } from "@/features/shared/use-studio"
import { SetOnPrinter } from "@/features/spool/components/set-on-printer"
import { SpoolChanges } from "@/features/spool/components/spool-changes"
import { needsAsking, type SlotChoice, slotChoice } from "@/features/spool/slot-choice"
import { formatDate, formatYen } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import type { Filament } from "@/models/filament"
import type { PrinterSlot } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { useLoadSpool } from "@/services/api/printer-slot/use-load-spool"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

interface SpoolSheetProps {
	id: string
}

function BackToShelf() {
	return (
		<Link
			to="/shelf"
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
		>
			<ChevronLeft aria-hidden className="size-5" />
			Shelf
		</Link>
	)
}

interface SlotButtonProps {
	slot: PrinterSlot
	spool: Spool
	choice: SlotChoice
	holder: Filament | undefined
}

function SlotButton(props: SlotButtonProps) {
	const { slot, spool, choice } = props
	const [asking, setAsking] = useState(false)
	const load = useLoadSpool()
	const put = () =>
		load.mutate({ slot: slot.slot, spoolId: spool.id }, { onSuccess: () => setAsking(false) })

	if (asking) {
		return (
			<li className="flex flex-col gap-2 border-b py-2 text-sm">
				<p>
					{choice.kind === "replaces"
						? `${slot.slot} holds ${props.holder?.name ?? "another spool"}. Put this spool there instead?`
						: "This spool is empty. Put it in anyway?"}
				</p>
				<div className="flex gap-2">
					<Button disabled={load.isPending} onClick={put}>
						Put it in {slot.slot}
					</Button>
					<Button variant="ghost" onClick={() => setAsking(false)}>
						Cancel
					</Button>
				</div>
			</li>
		)
	}

	return (
		<li className="border-b">
			<button
				type="button"
				disabled={choice.kind === "here" || load.isPending}
				className="flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-sm disabled:opacity-60"
				onClick={() => (needsAsking(choice, spool) ? setAsking(true) : put())}
			>
				<span className="font-medium">{slot.slot}</span>
				<span className="min-w-0 text-xs text-muted-foreground wrap-anywhere">
					{choice.kind === "here" ? "This spool is here" : (props.holder?.name ?? "Free")}
				</span>
			</button>
			{load.isError && (
				<p role="alert" className="pb-2 text-sm font-medium text-late">
					{problemText("The slot was not saved", load.error)}
				</p>
			)}
		</li>
	)
}

export function SpoolSheet(props: SpoolSheetProps) {
	const [spools, filaments, slots] = useSuspenseQueries({
		queries: [getSpoolsQueryOptions(), getFilamentsQueryOptions(), getPrinterSlotsQueryOptions()],
	})
	const spool = spools.data.find((entry) => entry.id === props.id)

	if (!spool) {
		return (
			<div className="flex flex-col gap-2">
				<BackToShelf />
				<p className="text-sm">No such spool. It may be from before a database reset.</p>
			</div>
		)
	}

	const filament = filaments.data.find((entry) => entry.key === spool.filamentKey)
	const holding = slots.data.find((slot) => slot.spoolId === spool.id)
	const holderOf = (slot: PrinterSlot) =>
		slot.spoolId === undefined
			? undefined
			: filaments.data.find(
					(entry) =>
						entry.key === spools.data.find((other) => other.id === slot.spoolId)?.filamentKey,
				)

	return (
		<div className="flex flex-col gap-6">
			<BackToShelf />
			<div className="flex flex-col gap-3">
				<span
					className="block h-16 w-full border"
					style={{ background: swatchBackground(filament?.colourHex, filament?.speckleColourHex) }}
				/>
				<div>
					<h1 className="type-large break-words">{filament?.name ?? spool.filamentKey}</h1>
					<p className="text-sm text-muted-foreground">
						{filament?.brand ?? "Unknown filament"}, {filament?.material ?? "unknown material"}
					</p>
				</div>
				<p className="type-title">
					{Math.round(spool.remainingGrams)} g left of {spool.netGrams} g
					{spool.status === "empty" && ", empty"}
					{spool.status === "sealed" && ", sealed"}
				</p>
				<p className="text-sm text-muted-foreground">
					{formatYen(spool.priceYen)}, {spool.shop}, {spool.purchasedOn}
				</p>
				<p className="text-sm">{holding ? `In ${holding.slot}.` : "Not in a slot."}</p>
				<p className="text-sm text-muted-foreground">
					{spool.lastDriedOn ? `Dried ${formatDate(spool.lastDriedOn)}.` : "No drying seen."}
				</p>
				<Link
					to="/spools/$id/label"
					params={{ id: spool.id }}
					className="flex min-h-11 w-fit items-center text-sm font-medium underline"
				>
					Label
				</Link>
			</div>
			<SpoolChanges spool={spool} />
			<Panel title="Put in a slot">
				{slots.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">No slots reported yet.</p>
				) : (
					<ul className="border-t">
						{slots.data.map((slot) => (
							<SlotButton
								key={slot.slot}
								slot={slot}
								spool={spool}
								choice={slotChoice(slot, spool)}
								holder={holderOf(slot)}
							/>
						))}
					</ul>
				)}
				{holding !== undefined && <SetOnPrinter slotName={holding.slot} spoolId={spool.id} />}
			</Panel>
		</div>
	)
}
