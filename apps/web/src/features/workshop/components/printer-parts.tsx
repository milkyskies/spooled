import { useSuspenseQueries } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { AddPart } from "@/features/shared/components/add-part"
import { Panel } from "@/features/shared/components/panel"
import {
	fitsLabels,
	isRefusedOnX2d,
	linkedCodeText,
	linkedSerialText,
	nozzleFacts,
	positionLabels,
} from "@/features/shared/printer-setup"
import { PartRow } from "@/features/workshop/components/part-row"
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
	add: ReactNode
	children: ReactNode
}

function PartSection(props: PartSectionProps) {
	return (
		<Panel title={props.title} aside={props.count > 0 && props.count}>
			{props.count === 0 ? (
				<p className="text-sm text-muted-foreground">{props.empty}</p>
			) : (
				<ul className="divide-y tile px-3 py-1">{props.children}</ul>
			)}
			<div className="flex flex-col items-start">{props.add}</div>
		</Panel>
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
				empty="No nozzles listed yet."
				add={<AddPart for="nozzle" />}
			>
				{retiredLast(nozzles.data).map((nozzle) => (
					<PartRow
						key={nozzle.key}
						kind="nozzle"
						part={nozzle}
						facts={nozzleFacts(nozzle)}
						notes={present([
							fitsLabels[nozzle.fits],
							nozzle.serial && linkedSerialText(nozzle.serial),
							nozzle.notes,
						])}
						place={placeOf(nozzle, nozzlePosition(fitted.data, nozzle.key))}
					/>
				))}
			</PartSection>
			<PartSection
				title="Build plates"
				count={beds.data.length}
				empty="No build plates listed yet."
				add={<AddPart for="bed" />}
			>
				{retiredLast(beds.data).map((bed) => (
					<PartRow
						key={bed.key}
						kind="bed"
						part={bed}
						facts={bed.bedType}
						notes={present([
							isRefusedOnX2d(bed.bedType) && "Bambu Studio refuses this type on the X2D.",
							bed.reportedId && linkedCodeText(bed.reportedId),
							bed.notes,
						])}
						place={placeOf(bed, fitted.data.bed.bed?.key === bed.key ? "bed" : undefined)}
					/>
				))}
			</PartSection>
		</div>
	)
}
