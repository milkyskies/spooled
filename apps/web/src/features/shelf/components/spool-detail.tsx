import { Link } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import { useState } from "react"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { Button } from "@/features/shared/ui/button"
import { CorrectPurchaseForm } from "@/features/shelf/components/correct-purchase-form"
import { lowGrams, SlotBadge, Swatch, statusWord } from "@/features/shelf/components/spool-table"
import { bedSettingText, nozzleSettingText } from "@/features/shelf/filament-settings"
import { materialName, materialOf, type ShelfSpool } from "@/features/shelf/shelf-groups"
import { formatDate, formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Filament } from "@/models/filament"
import { slotDisplayName } from "@/models/printer-slot"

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

interface FactProps {
	term: string
	children: React.ReactNode
}

function Fact(props: FactProps) {
	return (
		<div className="flex items-baseline justify-between gap-3 border-b py-1.5 text-sm">
			<dt className="text-muted-foreground">{props.term}</dt>
			<dd className="min-w-0 text-right wrap-anywhere">{props.children}</dd>
		</div>
	)
}

interface SpoolFactsProps {
	item: ShelfSpool
}

function SpoolFacts(props: SpoolFactsProps) {
	const { spool, filament } = props.item
	const [correcting, setCorrecting] = useState(false)
	const fraction = spool.netGrams > 0 ? Math.min(1, spool.remainingGrams / spool.netGrams) : 0
	const low = spool.remainingGrams < lowGrams

	return (
		<div className="flex flex-col gap-4">
			<div className="relative">
				<Swatch item={props.item} className="h-16 w-full" />
				{props.item.slot !== undefined && (
					<span className="absolute top-2 right-2">
						<SlotBadge slot={props.item.slot} />
					</span>
				)}
			</div>
			<div className="flex flex-col gap-1.5">
				<p className="type-title">
					<span className={cn(low && "text-late")}>{Math.round(spool.remainingGrams)} g</span>
					<span className="text-sm font-normal text-muted-foreground">
						{" "}
						left of {spool.netGrams} g
					</span>
				</p>
				<span className="block h-[3px] bg-border">
					<span
						className={cn("block h-full", low ? "bg-late" : "bg-accent")}
						style={{ width: `${fraction * 100}%` }}
					/>
				</span>
			</div>
			<dl className="border-t">
				<Fact term="Material">{materialName(materialOf(props.item))}</Fact>
				<Fact term="Status">{statusWord(spool.status)}</Fact>
				<Fact term="Slot">
					{props.item.slot === undefined ? "Not in a slot" : slotDisplayName(props.item.slot)}
				</Fact>
				<Fact term="Bought">{formatDate(spool.purchasedOn)}</Fact>
				<Fact term="Price">{formatYen(spool.priceYen)}</Fact>
				<Fact term="Shop">{spool.shop}</Fact>
				<Fact term="Dried">
					{spool.lastDriedOn ? formatDate(spool.lastDriedOn) : "No drying seen"}
				</Fact>
			</dl>
			{filament && <FilamentSettings filament={filament} />}
			{filament?.notes && (
				<p className="text-xs leading-snug break-words whitespace-pre-wrap">{filament.notes}</p>
			)}
			<div className="flex flex-col gap-2">
				{correcting ? (
					<>
						<CorrectPurchaseForm spool={spool} onSaved={() => setCorrecting(false)} />
						<Button variant="ghost" onClick={() => setCorrecting(false)}>
							Cancel
						</Button>
					</>
				) : (
					<Button variant="outline" onClick={() => setCorrecting(true)}>
						Correct purchase
					</Button>
				)}
				<Button variant="outline" render={<Link to="/spools/$id" params={{ id: spool.id }} />}>
					Open spool and label
				</Button>
			</div>
		</div>
	)
}

interface SpoolDetailProps {
	item: ShelfSpool
	colourName: string | undefined
	onClose: () => void
}

const subtitle = (props: SpoolDetailProps) =>
	[props.item.filament?.brand ?? "Unknown filament", props.colourName].filter(Boolean).join(", ")

const titleOf = (item: ShelfSpool) => item.filament?.name ?? item.spool.filamentKey

export function SpoolPanel(props: SpoolDetailProps) {
	return (
		<DetailPanel
			label="Spool"
			title={
				<>
					<h2 className="type-heading break-words">{titleOf(props.item)}</h2>
					<p className="text-xs text-muted-foreground">{subtitle(props)}</p>
				</>
			}
			onClose={props.onClose}
		>
			<div className="p-3">
				<SpoolFacts item={props.item} />
			</div>
		</DetailPanel>
	)
}

export function SpoolView(props: SpoolDetailProps) {
	return (
		<article aria-label="Spool" className="flex flex-col gap-4">
			<Button variant="ghost" className="-ml-3 w-fit" onClick={props.onClose}>
				<ChevronLeft aria-hidden className="size-5" />
				Shelf
			</Button>
			<div className="min-w-0">
				<h1 className="type-large break-words">{titleOf(props.item)}</h1>
				<p className="text-sm text-muted-foreground">{subtitle(props)}</p>
			</div>
			<SpoolFacts item={props.item} />
		</article>
	)
}
