import { useQuery } from "@tanstack/react-query"
import { env } from "@/config/env"
import { PrintAgain } from "@/features/designs/components/print-again"
import { VersionPicture } from "@/features/designs/components/version-picture"
import {
	differenceText,
	printsText,
	sliceText,
	verdictText,
} from "@/features/designs/plate-version-wording"
import { shortHash } from "@/features/queue/run-version-wording"
import { cn } from "@/lib/utils"
import type { PlateVersion } from "@/models/plate-version"
import type { JobPurpose } from "@/models/print-job"
import { getPlateVersionsQueryOptions } from "@/services/api/plate/get-plate-versions-query-options"

interface PlateVersionsProps {
	plateId: string
	lastPurpose: JobPurpose | undefined
}

interface VersionSheetProps {
	version: PlateVersion
	lastPurpose: JobPurpose | undefined
}

interface CommitLineProps {
	version: PlateVersion
}

// The fab commit that made the version, with its subject as the version's note.
function CommitLine(props: CommitLineProps) {
	const { commit, changed, uncommitted } = props.version

	if (commit === undefined) {
		return (
			<p className="text-sm wrap-anywhere">
				<span className="text-muted-foreground">no commit</span>
				{changed && ` · ${changed}`}
			</p>
		)
	}

	return (
		<p className="text-sm wrap-anywhere">
			{env.VITE_FAB_COMMIT_URL ? (
				<a
					href={`${env.VITE_FAB_COMMIT_URL}${commit}`}
					target="_blank"
					rel="noreferrer"
					className="font-mono text-xs underline underline-offset-2"
				>
					{commit}
				</a>
			) : (
				<span className="font-mono text-xs">{commit}</span>
			)}
			{uncommitted && <span className="text-muted-foreground"> with uncommitted changes</span>}
			{changed && ` · ${changed}`}
		</p>
	)
}

function VersionSheet(props: VersionSheetProps) {
	const { version } = props

	return (
		<li className="flex flex-col gap-2 border-t pt-2">
			<div className="flex items-baseline justify-between gap-2">
				<h4
					className="type-title"
					title={version.modelHash ? `Model ${shortHash(version.modelHash)}` : undefined}
				>
					v{version.number}
				</h4>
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
			<CommitLine version={version} />
			{version.slices.length > 0 && (
				<ul className="flex flex-col text-xs text-muted-foreground">
					{version.slices.map((slice) => (
						<li key={slice.fileId} title={`File ${shortHash(slice.fingerprint)}`}>
							{sliceText(slice)}
						</li>
					))}
				</ul>
			)}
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
			<PrintAgain version={version} lastPurpose={props.lastPurpose} />
		</li>
	)
}

export function PlateVersions(props: PlateVersionsProps) {
	const { data: versions } = useQuery(getPlateVersionsQueryOptions(props.plateId))

	if (!versions || versions.length === 0) return null

	return (
		<ul className="flex flex-col gap-2">
			{versions.map((version) => (
				<VersionSheet key={version.id} version={version} lastPurpose={props.lastPurpose} />
			))}
		</ul>
	)
}
