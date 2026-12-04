import type { PlateObjectsEncoded } from "@/services/api/_generated/spooled"

export interface PlateObject {
	readonly id: number
	readonly name: string
	readonly skipped: boolean
}

export interface PlateObjects {
	readonly plate: string
	readonly plateNumber: number
	readonly objects: ReadonlyArray<PlateObject>
	// A data: URL of the sliced file's top view of the plate.
	readonly picture: string | undefined
}

export const plateObjectsFromApi = (dto: PlateObjectsEncoded): PlateObjects => ({
	plate: dto.plate,
	plateNumber: dto.plateNumber,
	objects: dto.objects.map(({ id, name, skipped }) => ({ id, name, skipped })),
	picture: dto.picture ?? undefined,
})
