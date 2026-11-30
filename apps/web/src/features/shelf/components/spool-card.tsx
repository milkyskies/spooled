import type { ShelfSpool } from "@/features/shelf/shelf-groups"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"

const lowGrams = 150

interface SpoolCardProps {
	item: ShelfSpool
}

export function SpoolCard(props: SpoolCardProps) {
	const spool = props.item.spool
	const filament = props.item.filament
	const fraction = spool.netGrams > 0 ? Math.min(1, spool.remainingGrams / spool.netGrams) : 0
	const low = spool.remainingGrams < lowGrams

	return (
		<li className="flex flex-col bg-ticket text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
			<div
				className="relative h-16 border-b border-ticket-foreground/20"
				style={{
					background: swatchBackground(filament?.colourHex, filament?.speckleColourHex),
				}}
			>
				{props.item.slot && (
					<span className="absolute top-2 right-2 bg-foreground px-1.5 py-0.5 font-heading text-sm font-bold uppercase tracking-wide text-background">
						{props.item.slot}
					</span>
				)}
				{spool.status === "sealed" && (
					<span className="absolute bottom-2 left-2 bg-ticket/90 px-1.5 py-0.5 text-xs uppercase">
						Sealed
					</span>
				)}
			</div>
			<div className="flex flex-1 flex-col gap-2 p-3">
				<div className="min-w-0">
					<p className="text-sm leading-snug font-medium break-words">
						{filament?.name ?? spool.filamentKey}
					</p>
					<p className="text-xs text-ticket-foreground/60">
						{filament?.brand ?? "Unknown filament"}
					</p>
				</div>
				{filament?.slicerPreset && (
					<p className="text-xs leading-snug break-words text-ticket-foreground/60">
						Preset: {filament.slicerPreset}
					</p>
				)}
				{filament?.notes && (
					<p className="text-xs leading-snug break-words whitespace-pre-wrap">{filament.notes}</p>
				)}
				<div className="mt-auto flex flex-col gap-1">
					<div className="flex items-baseline justify-between gap-2">
						<span
							className={cn("font-heading text-2xl font-bold leading-none", low && "text-late")}
						>
							{Math.round(spool.remainingGrams)} g
						</span>
						<span className="text-xs text-ticket-foreground/60">of {spool.netGrams} g</span>
					</div>
					<div className="h-1.5 bg-ticket-foreground/15">
						<div
							className={cn("h-full", low ? "bg-late" : "bg-ticket-foreground/70")}
							style={{ width: `${fraction * 100}%` }}
						/>
					</div>
				</div>
			</div>
		</li>
	)
}
