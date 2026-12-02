import { Link } from "@tanstack/react-router"
import { ChevronDown } from "lucide-react"
import { useId, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { CorrectPurchaseForm } from "@/features/shelf/components/correct-purchase-form"
import { bedSettingText, nozzleSettingText } from "@/features/shelf/filament-settings"
import type { ShelfSpool } from "@/features/shelf/shelf-groups"
import { formatDate } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import { cn } from "@/lib/utils"
import type { Filament } from "@/models/filament"

const lowGrams = 150

interface FilamentSettingsProps {
	filament: Filament
}

function FilamentSettings(props: FilamentSettingsProps) {
	const { nozzleSettings, bedSettings } = props.filament

	if (nozzleSettings.length === 0 && bedSettings.length === 0) return null

	return (
		<ul className="text-xs leading-snug wrap-anywhere text-muted-foreground">
			{nozzleSettings.map((setting) => (
				<li key={setting.diameterMm}>{nozzleSettingText(setting)}</li>
			))}
			{bedSettings.map((setting) => (
				<li key={setting.bedType} className={cn(!setting.usable && "font-medium text-late")}>
					{bedSettingText(setting)}
				</li>
			))}
		</ul>
	)
}

interface SpoolCardProps {
	item: ShelfSpool
	colourName: string | undefined
}

export function SpoolCard(props: SpoolCardProps) {
	const spool = props.item.spool
	const filament = props.item.filament
	const fraction = spool.netGrams > 0 ? Math.min(1, spool.remainingGrams / spool.netGrams) : 0
	const low = spool.remainingGrams < lowGrams
	const detailsId = useId()
	const [open, setOpen] = useState(false)
	const [correcting, setCorrecting] = useState(false)

	return (
		// The card and its details take one row track each, so closed cards in a row stay the same height and opening one card leaves its neighbours alone.
		<li className={cn("row-span-2 mb-3 grid grid-rows-subgrid", open && "relative")}>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={open ? detailsId : undefined}
				className={cn(
					"peer flex min-w-0 flex-col overflow-hidden tile text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
					open && "rounded-b-none after:absolute after:inset-0",
				)}
				onClick={() => setOpen(!open)}
			>
				<span
					className="relative block h-16 w-full border-b"
					style={{
						background: swatchBackground(filament?.colourHex, filament?.speckleColourHex),
					}}
				>
					{props.item.slot && (
						<span className="absolute top-2 right-2 rounded-sm bg-foreground px-1.5 py-0.5 text-sm font-medium text-background">
							{props.item.slot}
						</span>
					)}
					{spool.status === "sealed" && (
						<span className="absolute bottom-2 left-2 rounded-sm bg-card/90 px-1.5 py-0.5 text-xs">
							Sealed
						</span>
					)}
				</span>
				<span className="flex w-full flex-1 flex-col gap-2 p-3">
					<span className="min-w-0">
						<span className="block text-sm leading-snug font-medium break-words">
							{filament?.name ?? spool.filamentKey}
						</span>
						<span className="block text-xs text-muted-foreground">
							{[filament?.brand ?? "Unknown filament", props.colourName].filter(Boolean).join(", ")}
						</span>
					</span>
					<span className="mt-auto flex flex-col gap-1">
						<span className="flex items-center justify-between gap-2">
							<span className={cn("type-title", low && "text-late")}>
								{Math.round(spool.remainingGrams)} g
							</span>
							<ChevronDown
								aria-hidden
								className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")}
							/>
						</span>
						<span className="block h-[3px] bg-border">
							<span
								className={cn("block h-full", low ? "bg-late" : "bg-accent")}
								style={{ width: `${fraction * 100}%` }}
							/>
						</span>
					</span>
				</span>
			</button>
			{open && (
				<div
					id={detailsId}
					className="relative flex min-w-0 flex-col gap-2 self-start rounded-b-sm bg-card px-3 pb-3 peer-hover:bg-muted"
				>
					<p className="text-xs text-muted-foreground">of {spool.netGrams} g</p>
					{spool.lastDriedOn && (
						<p className="text-xs text-muted-foreground">Dried {formatDate(spool.lastDriedOn)}</p>
					)}
					<Link
						to="/spools/$id"
						params={{ id: spool.id }}
						className="flex min-h-11 items-center text-sm font-medium underline"
					>
						Open spool and label
					</Link>
					{filament && <FilamentSettings filament={filament} />}
					{filament?.notes && (
						<p className="text-xs leading-snug break-words whitespace-pre-wrap">{filament.notes}</p>
					)}
					{correcting ? (
						<CorrectPurchaseForm spool={spool} onSaved={() => setCorrecting(false)} />
					) : (
						<Button variant="outline" onClick={() => setCorrecting(true)}>
							Correct purchase
						</Button>
					)}
				</div>
			)}
		</li>
	)
}
