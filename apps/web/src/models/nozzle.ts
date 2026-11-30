import { Data } from "effect"
import type { NozzleEncoded } from "@/services/api/_generated/spooled"

export type NozzleFlow = NozzleEncoded["flow"]

export type NozzleFits = NozzleEncoded["fits"]

export class Nozzle extends Data.Class<{
	readonly key: string
	readonly name: string
	readonly diameterMm: number
	readonly flow: NozzleFlow
	readonly material: string
	readonly fits: NozzleFits
	readonly serial: string | undefined
	readonly notes: string | undefined
	readonly retired: boolean
}> {
	static fromApi(dto: NozzleEncoded): Nozzle {
		return new Nozzle({
			key: dto.key,
			name: dto.name,
			diameterMm: dto.diameterMm,
			flow: dto.flow,
			material: dto.material,
			fits: dto.fits,
			serial: dto.serial ?? undefined,
			notes: dto.notes ?? undefined,
			retired: dto.retiredAt !== null,
		})
	}
}
