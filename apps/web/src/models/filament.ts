import { Data } from "effect"
import type { BedType } from "@/models/bed"
import type { NozzlePosition } from "@/models/fitted"
import type { FilamentEncoded } from "@/services/api/_generated/spooled"

// The values that differ from the slicer preset. An undefined value keeps the preset's.
export interface Recipe {
	readonly flowRatio: number | undefined
	readonly fanMinSpeedPercent: number | undefined
	readonly fanMaxSpeedPercent: number | undefined
	readonly overhangFanSpeedPercent: number | undefined
	readonly noFanFirstLayers: number | undefined
	readonly retractionLengthMm: number | undefined
	readonly retractionSpeedMmPerS: number | undefined
}

export const noRecipe: Recipe = {
	flowRatio: undefined,
	fanMinSpeedPercent: undefined,
	fanMaxSpeedPercent: undefined,
	overhangFanSpeedPercent: undefined,
	noFanFirstLayers: undefined,
	retractionLengthMm: undefined,
	retractionSpeedMmPerS: undefined,
}

export interface NozzleSetting {
	readonly diameterMm: number
	readonly slicerPreset: string
	readonly nozzleTemperatureC: number | undefined
	readonly recipe: Recipe
}

export interface BedSetting {
	readonly bedType: BedType
	readonly usable: boolean
	readonly bedTemperatureC: number | undefined
}

export interface FilamentLimits {
	readonly nozzleMinC: number
	readonly nozzleMaxC: number
	readonly bedMinC: number
	readonly bedMaxC: number
	readonly maxFlowMm3PerS: number | undefined
	readonly basis: "maker" | "other" | "owner"
	readonly source: string
}

export interface FilamentTest {
	readonly id: string
	readonly position: NozzlePosition
	readonly nozzleKey: string
	readonly bedKey: string
	readonly testedAt: Date
	readonly passed: boolean
	// The filament's settings there still equal the ones it was printed with.
	readonly current: boolean
	readonly notes: string | undefined
}

export class Filament extends Data.Class<{
	readonly key: string
	// Shared by every colour of one product, so the joint check counts them as one plastic.
	readonly productLine: string
	// The filament's identifier in Bambu Studio and on the AMS slot.
	readonly studioId: string
	readonly name: string
	readonly brand: string
	readonly material: string
	readonly colourHex: string | undefined
	readonly speckleColourHex: string | undefined
	readonly notes: string | undefined
	readonly nozzleSettings: ReadonlyArray<NozzleSetting>
	readonly bedSettings: ReadonlyArray<BedSetting>
	readonly limits: FilamentLimits | undefined
	// Newest first.
	readonly tests: ReadonlyArray<FilamentTest>
}> {
	static fromApi(dto: FilamentEncoded): Filament {
		return new Filament({
			key: dto.key,
			productLine: dto.productLine,
			studioId: dto.studioId,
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
				recipe: {
					flowRatio: setting.recipe?.flowRatio ?? undefined,
					fanMinSpeedPercent: setting.recipe?.fanMinSpeedPercent ?? undefined,
					fanMaxSpeedPercent: setting.recipe?.fanMaxSpeedPercent ?? undefined,
					overhangFanSpeedPercent: setting.recipe?.overhangFanSpeedPercent ?? undefined,
					noFanFirstLayers: setting.recipe?.noFanFirstLayers ?? undefined,
					retractionLengthMm: setting.recipe?.retractionLengthMm ?? undefined,
					retractionSpeedMmPerS: setting.recipe?.retractionSpeedMmPerS ?? undefined,
				},
			})),
			bedSettings: dto.bedSettings.map((setting) => ({
				bedType: setting.bedType,
				usable: setting.usable,
				bedTemperatureC: setting.bedTemperatureC ?? undefined,
			})),
			limits: dto.limits
				? { ...dto.limits, maxFlowMm3PerS: dto.limits.maxFlowMm3PerS ?? undefined }
				: undefined,
			tests: dto.tests.map((test) => ({
				id: test.id,
				position: test.position,
				nozzleKey: test.nozzleKey,
				bedKey: test.bedKey,
				testedAt: new Date(test.testedAt),
				passed: test.passed,
				current: test.current,
				notes: test.notes ?? undefined,
			})),
		})
	}
}
