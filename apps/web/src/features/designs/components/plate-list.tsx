import { useSuspenseQuery } from "@tanstack/react-query"
import { CostLine } from "@/features/designs/components/cost-line"
import { estimateWording, type FilamentName } from "@/features/designs/cost-wording"
import { Panel } from "@/features/shared/components/panel"
import { slicedForText } from "@/features/shared/printer-setup"
import { formatMinutes } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import type { DesignCosts } from "@/models/design-costs"
import type { Filament } from "@/models/filament"
import type { Plate, PlateFilament } from "@/models/plate"
import { getDesignPlatesQueryOptions } from "@/services/api/plate/get-design-plates-query-options"

interface PlateListProps {
	designSlug: string
	costs: DesignCosts
	filaments: ReadonlyArray<Filament>
	filamentName: FilamentName
}

interface PlateSheetProps {
	plate: Plate
	costs: DesignCosts
	filaments: ReadonlyArray<Filament>
	filamentName: FilamentName
}

interface FilamentLineProps {
	estimate: PlateFilament
	filament: Filament | undefined
}

function FilamentLine(props: FilamentLineProps) {
	return (
		<li className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2">
			<span
				aria-hidden
				className="h-6 border border-ticket-foreground/30"
				style={{
					background: swatchBackground(props.filament?.colourHex, props.filament?.speckleColourHex),
				}}
			/>
			<span className="text-sm wrap-anywhere">
				{props.filament?.name ?? props.estimate.filamentKey}
			</span>
			<span className="text-sm font-medium">{props.estimate.grams} g</span>
		</li>
	)
}

function PlateSheet(props: PlateSheetProps) {
	const plate = props.plate
	const estimate = props.costs.plates.find((entry) => entry.plateId === plate.id)?.estimate
	const slicedFor = slicedForText(plate)
	const wording = estimate && estimateWording(estimate, props.filamentName)

	return (
		<li className="flex flex-col gap-2 bg-ticket px-3 py-2 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
			<h3 className="font-heading text-2xl font-bold leading-tight wrap-anywhere">{plate.name}</h3>
			{plate.filaments.length > 0 && (
				<ul className="flex flex-col gap-1">
					{plate.filaments.map((estimated) => (
						<FilamentLine
							key={estimated.filamentKey}
							estimate={estimated}
							filament={props.filaments.find((entry) => entry.key === estimated.filamentKey)}
						/>
					))}
				</ul>
			)}
			<dl className="mt-auto">
				<CostLine
					label="Time"
					value={plate.minutes === undefined ? "Unknown" : formatMinutes(plate.minutes)}
				/>
				{slicedFor && <CostLine label="Sliced for" value={slicedFor} />}
				{plate.outputs.length > 0 && (
					<CostLine
						label="Makes"
						value={plate.outputs
							.map((output) => `${output.quantity} × ${output.productSku}`)
							.join(", ")}
					/>
				)}
				{wording && <CostLine label="Estimate" value={wording.value} note={wording.note} />}
			</dl>
			{plate.notes && (
				<p className="text-xs text-ticket-foreground/70 whitespace-pre-wrap wrap-anywhere">
					{plate.notes}
				</p>
			)}
		</li>
	)
}

export function PlateList(props: PlateListProps) {
	const { data: plates } = useSuspenseQuery(getDesignPlatesQueryOptions(props.designSlug))

	return (
		<Panel title="Plates" aside={plates.length > 0 && plates.length}>
			{plates.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					No plates yet, so the cost of printing this design is unknown.
				</p>
			) : (
				<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4">
					{plates.map((plate) => (
						<PlateSheet
							key={plate.id}
							plate={plate}
							costs={props.costs}
							filaments={props.filaments}
							filamentName={props.filamentName}
						/>
					))}
				</ul>
			)}
		</Panel>
	)
}
