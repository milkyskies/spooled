import { useSuspenseQueries } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { Panel } from "@/features/shared/components/panel"
import {
	fitsLabels,
	isRefusedOnX2d,
	nozzleFacts,
	positionLabels,
} from "@/features/shared/printer-setup"
import { cn } from "@/lib/utils"
import type { Bed } from "@/models/bed"
import type { Fitted, FittedPosition } from "@/models/fitted"
import type { Nozzle } from "@/models/nozzle"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getFittedQueryOptions } from "@/services/api/fitted/get-fitted-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"

interface PartSectionProps {
	title: string
	count: number
	empty: string
	children: ReactNode
}

function PartSection(props: PartSectionProps) {
	return (
		<Panel title={props.title} aside={props.count > 0 && props.count}>
			{props.count === 0 ? (
				<p className="text-sm text-muted-foreground">{props.empty}</p>
			) : (
				<ul className="divide-y divide-dashed divide-ticket-foreground/25 bg-ticket px-3 py-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
					{props.children}
				</ul>
			)}
		</Panel>
	)
}

interface PartRowProps {
	part: Nozzle | Bed
	facts: string
	notes: ReadonlyArray<string>
	place: string | undefined
}

function PartRow(props: PartRowProps) {
	return (
		<li className={cn("py-1.5 wrap-anywhere", props.part.retired && "text-ticket-foreground/60")}>
			<div className="flex flex-wrap items-baseline justify-between gap-x-3">
				<h3 className="font-heading text-xl font-semibold leading-tight">{props.part.name}</h3>
				{props.place && <p className="text-xs">{props.place}</p>}
			</div>
			<p className="text-sm">{props.facts}</p>
			{props.notes.map((note) => (
				<p key={note} className="text-xs whitespace-pre-wrap text-ticket-foreground/70">
					{note}
				</p>
			))}
		</li>
	)
}

const placeOf = (part: Nozzle | Bed, position: FittedPosition | undefined) => {
	if (part.retired) return "Retired"

	return position && `On the printer, ${positionLabels[position].toLowerCase()}`
}

const nozzlePosition = (fitted: Fitted, key: string): FittedPosition | undefined =>
	[fitted.leftNozzle, fitted.rightNozzle].find((side) => side.nozzle?.key === key)?.position

const present = (notes: ReadonlyArray<string | false | undefined>) =>
	notes.filter((note) => typeof note === "string")

const retiredLast = <Part extends Nozzle | Bed>(parts: ReadonlyArray<Part>) =>
	parts.toSorted((one, other) => Number(one.retired) - Number(other.retired))

export function PrinterParts() {
	const [nozzles, beds, fitted] = useSuspenseQueries({
		queries: [getNozzlesQueryOptions(), getBedsQueryOptions(), getFittedQueryOptions()],
	})

	return (
		<div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
			<PartSection
				title="Nozzles"
				count={nozzles.data.length}
				empty="No nozzles listed yet. Claude adds them through MCP."
			>
				{retiredLast(nozzles.data).map((nozzle) => (
					<PartRow
						key={nozzle.key}
						part={nozzle}
						facts={nozzleFacts(nozzle)}
						notes={present([
							fitsLabels[nozzle.fits],
							nozzle.serial && `Serial ${nozzle.serial}`,
							nozzle.notes,
						])}
						place={placeOf(nozzle, nozzlePosition(fitted.data, nozzle.key))}
					/>
				))}
			</PartSection>
			<PartSection
				title="Build plates"
				count={beds.data.length}
				empty="No build plates listed yet. Claude adds them through MCP."
			>
				{retiredLast(beds.data).map((bed) => (
					<PartRow
						key={bed.key}
						part={bed}
						facts={bed.bedType}
						notes={present([
							isRefusedOnX2d(bed.bedType) && "Bambu Studio refuses this type on the X2D.",
							bed.reportedId && `The printer reports it as ${bed.reportedId}`,
							bed.notes,
						])}
						place={placeOf(bed, fitted.data.bed.bed?.key === bed.key ? "bed" : undefined)}
					/>
				))}
			</PartSection>
		</div>
	)
}
