import { useQuery } from "@tanstack/react-query"
import { VersionPicture } from "@/features/designs/components/version-picture"
import { differenceText, printsText, verdictText } from "@/features/designs/plate-version-wording"
import { cn } from "@/lib/utils"
import type { PlateVersion } from "@/models/plate-version"
import { getPlateVersionsQueryOptions } from "@/services/api/plate/get-plate-versions-query-options"

interface PlateVersionsProps {
	plateId: string
}

interface VersionSheetProps {
	version: PlateVersion
}

function VersionSheet(props: VersionSheetProps) {
	const { version } = props
	const sliceNote = version.commit
		? `${version.commit}${version.uncommitted ? ", with uncommitted changes" : ""}`
		: undefined

	return (
		<li className="flex flex-col gap-2 border-t pt-2">
			<div className="flex items-baseline justify-between gap-2">
				<h4 className="type-title">Version {version.number}</h4>
				<span className="text-xs text-muted-foreground">
					{printsText(version.printJobIds.length)}
				</span>
			</div>
			<p
				className={cn(
					"text-sm font-medium",
					version.verdict === "failed" && "text-late",
					version.verdict === "untested" && "text-muted-foreground",
				)}
			>
				{verdictText(version.verdict)}
				{version.verdictReason && (
					<span className="font-normal text-foreground"> · {version.verdictReason}</span>
				)}
			</p>
			{version.changed && <p className="text-sm wrap-anywhere">{version.changed}</p>}
			{sliceNote && <p className="text-xs text-muted-foreground wrap-anywhere">{sliceNote}</p>}
			{version.measurements.length > 0 && (
				<ul className="flex flex-col gap-1">
					{version.measurements.map((measurement) => (
						<li key={measurement.name} className="text-sm">
							<span className="wrap-anywhere">{measurement.name}</span>
							<span className="block text-xs text-muted-foreground">
								Designed {measurement.designedMm} mm, measured {measurement.measuredMm} mm (
								{differenceText(measurement)}){measurement.note && ` · ${measurement.note}`}
							</span>
						</li>
					))}
				</ul>
			)}
			<VersionPicture version={version} />
		</li>
	)
}

export function PlateVersions(props: PlateVersionsProps) {
	const { data: versions } = useQuery(getPlateVersionsQueryOptions(props.plateId))

	if (!versions || versions.length === 0) return null

	return (
		<ul className="flex flex-col gap-2">
			{versions.map((version) => (
				<VersionSheet key={version.id} version={version} />
			))}
		</ul>
	)
}
