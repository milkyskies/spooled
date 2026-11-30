import { Data } from "effect"
import type { BedType } from "@/models/bed"
import type { FilamentEncoded } from "@/services/api/_generated/spooled"

export interface NozzleSetting {
	readonly diameterMm: number
	readonly slicerPreset: string
	readonly nozzleTemperatureC: number | undefined
}

export interface BedSetting {
	readonly bedType: BedType
	readonly usable: boolean
	readonly bedTemperatureC: number | undefined
}

export class Filament extends Data.Class<{
	readonly key: string
	readonly name: string
	readonly brand: string
	readonly material: string
	readonly colourHex: string | undefined
	readonly speckleColourHex: string | undefined
	readonly notes: string | undefined
	readonly nozzleSettings: ReadonlyArray<NozzleSetting>
	readonly bedSettings: ReadonlyArray<BedSetting>
}> {
	static fromApi(dto: FilamentEncoded): Filament {
		return new Filament({
			key: dto.key,
			name: dto.name,
			brand: dto.brand,
			material: dto.material,
			colourHex: dto.colourHex ?? undefined,
			speckleColourHex: dto.speckleColourHex ?? undefined,
			notes: dto.notes ?? undefined,
			nozzleSettings: dto.nozzleSettings.map((setting) => ({
				diameterMm: setting.diameterMm,
				slicerPreset: setting.slicerPreset,
				nozzleTemperatureC: setting.nozzleTemperatureC ?? undefined,
			})),
			bedSettings: dto.bedSettings.map((setting) => ({
				bedType: setting.bedType,
				usable: setting.usable,
				bedTemperatureC: setting.bedTemperatureC ?? undefined,
			})),
		})
	}
}
