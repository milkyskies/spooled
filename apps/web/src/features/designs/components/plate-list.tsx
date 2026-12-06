import { useSuspenseQuery } from "@tanstack/react-query"
import { PlateVersions } from "@/features/designs/components/plate-versions"
import { estimateWording, type FilamentName } from "@/features/designs/cost-wording"
import { CostLine } from "@/features/shared/components/cost-line"
import { Panel } from "@/features/shared/components/panel"
import { ReadinessMark } from "@/features/shared/components/readiness-mark"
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
				className="h-6 rounded-sm border border-swatch-edge"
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
		<li className="flex flex-col gap-2 tile px-3 py-2">
			<h3 className="type-title wrap-anywhere">{plate.name}</h3>
			<ReadinessMark readiness={plate.readiness} name={plate.name} className="-my-2" />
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
							.map(
								(output) =>
									`${output.quantity} × ${output.productSku}${output.way === 1 ? "" : `, way ${output.way}`}`,
							)
							.join(", ")}
					/>
				)}
				{wording && <CostLine label="Estimate" value={wording.value} note={wording.note} />}
			</dl>
			{plate.notes && (
				<p className="text-xs text-muted-foreground whitespace-pre-wrap wrap-anywhere">
					{plate.notes}
				</p>
			)}
			<PlateVersions plateId={plate.id} lastPurpose={plate.lastPurpose} />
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
