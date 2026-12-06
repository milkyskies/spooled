import { Data } from "effect"
import type { BedType } from "@/models/bed"
import type { JobPurpose } from "@/models/print-job"
import { Readiness } from "@/models/readiness"
import type { ListedPlate } from "@/services/api/_generated/spooled"

export interface PlateFilament {
	readonly filamentKey: string
	readonly grams: number
}

export interface PlateOutput {
	readonly productSku: string
	readonly quantity: number
	// Plates that list the product with the same way make it together. Another way is an alternative.
	readonly way: number
}

export class Plate extends Data.Class<{
	readonly id: string
	readonly designSlug: string
	readonly name: string
	readonly minutes: number | undefined
	readonly notes: string | undefined
	readonly nozzleDiameterMm: number | undefined
	readonly bedType: BedType | undefined
	readonly filaments: ReadonlyArray<PlateFilament>
	readonly outputs: ReadonlyArray<PlateOutput>
	readonly readiness: Readiness
	// The purpose of the plate's newest queued run, which Print again offers first.
	readonly lastPurpose: JobPurpose | undefined
}> {
	static fromApi(dto: ListedPlate): Plate {
		return new Plate({
			id: dto.id,
			designSlug: dto.designSlug,
			name: dto.name,
			minutes: dto.minutes ?? undefined,
			notes: dto.notes ?? undefined,
			nozzleDiameterMm: dto.nozzleDiameterMm ?? undefined,
			bedType: dto.bedType ?? undefined,
			filaments: dto.filaments,
			outputs: dto.outputs,
			readiness: Readiness.fromApi(dto.readiness),
			lastPurpose: dto.lastPurpose ?? undefined,
		})
	}
}
