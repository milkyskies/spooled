import { Data } from "effect"
import type { FilamentEncoded } from "@/services/api/_generated/spooled"

export type FilamentMaterial = "PETG" | "TPU" | "PLA" | "PLA_SUPPORT" | "OTHER"

export class Filament extends Data.Class<{
	readonly key: string
	readonly name: string
	readonly brand: string
	readonly material: FilamentMaterial
	readonly colourHex: string | undefined
}> {
	static fromApi(dto: FilamentEncoded): Filament {
		return new Filament({
			key: dto.key,
			name: dto.name,
			brand: dto.brand,
			material: dto.material,
			colourHex: dto.colourHex ?? undefined,
		})
	}
}
