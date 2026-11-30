import { Data } from "effect"
import { Bed } from "@/models/bed"
import { Nozzle, type NozzleFlow } from "@/models/nozzle"
import type {
	FittedBedEncoded,
	FittedEncoded,
	FittedNozzleEncoded,
} from "@/services/api/_generated/spooled"

export type NozzlePosition = FittedNozzleEncoded["position"]

export type FittedPosition = NozzlePosition | FittedBedEncoded["position"]

export type FittedAssignment = FittedNozzleEncoded["assignment"]

export type FittedMismatch =
	| FittedNozzleEncoded["mismatches"][number]
	| FittedBedEncoded["mismatches"][number]

export interface ReportedNozzle {
	readonly diameterMm: number | undefined
	readonly type: string | undefined
	readonly flow: NozzleFlow | undefined
	readonly serial: string | undefined
}

export class FittedNozzle extends Data.Class<{
	readonly position: NozzlePosition
	readonly nozzle: Nozzle | undefined
	readonly reported: ReportedNozzle | undefined
	readonly assignment: FittedAssignment
	readonly mismatches: ReadonlyArray<FittedMismatch>
	readonly contradicted: boolean
	readonly canRemember: boolean
	readonly candidateKeys: ReadonlyArray<string>
}> {
	static fromApi(dto: FittedNozzleEncoded): FittedNozzle {
		return new FittedNozzle({
			position: dto.position,
			nozzle: dto.nozzle ? Nozzle.fromApi(dto.nozzle) : undefined,
			reported: dto.reported
				? {
						diameterMm: dto.reported.diameterMm ?? undefined,
						type: dto.reported.type ?? undefined,
						flow: dto.reported.flow ?? undefined,
						serial: dto.reported.serial ?? undefined,
					}
				: undefined,
			assignment: dto.assignment,
			mismatches: dto.mismatches,
			contradicted: dto.contradicted,
			canRemember: dto.canRemember,
			candidateKeys: dto.candidateKeys,
		})
	}
}

export class FittedBed extends Data.Class<{
	readonly position: "bed"
	readonly bed: Bed | undefined
	readonly reportedId: string | undefined
	readonly assignment: FittedAssignment
	readonly mismatches: ReadonlyArray<FittedMismatch>
	readonly contradicted: boolean
	readonly canRemember: boolean
	readonly candidateKeys: ReadonlyArray<string>
}> {
	static fromApi(dto: FittedBedEncoded): FittedBed {
		return new FittedBed({
			position: dto.position,
			bed: dto.bed ? Bed.fromApi(dto.bed) : undefined,
			reportedId: dto.reportedId ?? undefined,
			assignment: dto.assignment,
			mismatches: dto.mismatches,
			contradicted: dto.contradicted,
			canRemember: dto.canRemember,
			candidateKeys: dto.candidateKeys,
		})
	}
}

export class Fitted extends Data.Class<{
	readonly leftNozzle: FittedNozzle
	readonly rightNozzle: FittedNozzle
	readonly bed: FittedBed
}> {
	static fromApi(dto: FittedEncoded): Fitted {
		return new Fitted({
			leftNozzle: FittedNozzle.fromApi(dto.leftNozzle),
			rightNozzle: FittedNozzle.fromApi(dto.rightNozzle),
			bed: FittedBed.fromApi(dto.bed),
		})
	}
}
