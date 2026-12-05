import { Data } from "effect"
import type { PlateVersionEncoded } from "@/services/api/_generated/spooled"

export type Verdict = PlateVersionEncoded["verdict"]

export interface Measurement {
	readonly name: string
	readonly designedMm: number
	readonly measuredMm: number
	readonly note: string | undefined
}

// A distinct sliced file of the version. A later one changed only the settings.
export interface VersionSlice {
	readonly fileId: string
	readonly fingerprint: string
	readonly slicedAt: Date
	readonly settingsOnly: boolean
}

export class PlateVersion extends Data.Class<{
	readonly id: string
	readonly plateId: string
	readonly number: number
	readonly modelHash: string | undefined
	readonly commit: string | undefined
	readonly uncommitted: boolean
	readonly changed: string | undefined
	readonly verdict: Verdict
	readonly verdictReason: string | undefined
	readonly measurements: ReadonlyArray<Measurement>
	readonly printJobIds: ReadonlyArray<string>
	// Newest first. A start sends the first.
	readonly slices: ReadonlyArray<VersionSlice>
	readonly hasPicture: boolean
}> {
	static fromApi(dto: PlateVersionEncoded): PlateVersion {
		return new PlateVersion({
			id: dto.id,
			plateId: dto.plateId,
			number: dto.number,
			modelHash: dto.modelHash ?? undefined,
			commit: dto.commit ?? undefined,
			uncommitted: dto.uncommitted,
			changed: dto.changed ?? undefined,
			verdict: dto.verdict,
			verdictReason: dto.verdictReason ?? undefined,
			measurements: dto.measurements.map((measurement) => ({
				name: measurement.name,
				designedMm: measurement.designedMm,
				measuredMm: measurement.measuredMm,
				note: measurement.note ?? undefined,
			})),
			printJobIds: dto.printJobIds,
			slices: dto.slices.map((slice) => ({
				fileId: slice.fileId,
				fingerprint: slice.fingerprint,
				slicedAt: new Date(slice.slicedAt),
				settingsOnly: slice.settingsOnly,
			})),
			hasPicture: dto.hasPicture,
		})
	}
}
