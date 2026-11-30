import { Data } from "effect"
import type { PlateRecord } from "@/services/api/_generated/spooled"

export interface PlateFilament {
	readonly filamentKey: string
	readonly grams: number
}

export interface PlateOutput {
	readonly productSku: string
	readonly quantity: number
}

export class Plate extends Data.Class<{
	readonly id: string
	readonly name: string
	readonly minutes: number | undefined
	readonly notes: string | undefined
	readonly filaments: ReadonlyArray<PlateFilament>
	readonly outputs: ReadonlyArray<PlateOutput>
}> {
	static fromApi(dto: PlateRecord): Plate {
		return new Plate({
			id: dto.id,
			name: dto.name,
			minutes: dto.minutes ?? undefined,
			notes: dto.notes ?? undefined,
			filaments: dto.filaments,
			outputs: dto.outputs,
		})
	}
}
