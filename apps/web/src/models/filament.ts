import { Data } from "effect"
import type { FilamentEncoded } from "@/services/api/_generated/spooled"

export class Filament extends Data.Class<{
	readonly key: string
	readonly name: string
	readonly brand: string
	readonly material: string
	readonly colourHex: string | undefined
	readonly speckleColourHex: string | undefined
	readonly slicerPreset: string | undefined
	readonly notes: string | undefined
	readonly nozzleTemperatureC: number | undefined
	readonly bedTemperatureC: number | undefined
}> {
	static fromApi(dto: FilamentEncoded): Filament {
		return new Filament({
			key: dto.key,
			name: dto.name,
			brand: dto.brand,
			material: dto.material,
			colourHex: dto.colourHex ?? undefined,
			speckleColourHex: dto.speckleColourHex ?? undefined,
			slicerPreset: dto.slicerPreset ?? undefined,
			notes: dto.notes ?? undefined,
			nozzleTemperatureC: dto.nozzleTemperatureC ?? undefined,
			bedTemperatureC: dto.bedTemperatureC ?? undefined,
		})
	}
}
