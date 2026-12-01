import { Array as Arr, Data, Option } from "effect"
import type { Filament } from "../models/filament"
import type { PlateRecord } from "../models/plate"

// How far the latest report on a plate's slice can be relied on.
export type SliceState = Data.TaggedEnum<{
	Unreported: object
	Stale: { readonly changed: ReadonlyArray<string> }
	// The report said current, and a filament of the plate has changed in spooled since.
	Outdated: { readonly filamentNames: Arr.NonEmptyReadonlyArray<string> }
	Current: object
}>
export const SliceState = Data.taggedEnum<SliceState>()

export const sliceState = (
	plate: PlateRecord,
	filaments: ReadonlyMap<string, Filament>,
): SliceState => {
	if (Option.isNone(plate.slice)) return SliceState.Unreported()

	const { current, changed, checkedAt } = plate.slice.value

	if (!current) return SliceState.Stale({ changed })

	const filamentNames = plate.filaments.flatMap(({ filamentKey }) => {
		const filament = filaments.get(filamentKey)

		return filament !== undefined && filament.updatedAt > checkedAt ? [filament.name] : []
	})

	return Arr.isArrayNonEmpty(filamentNames)
		? SliceState.Outdated({ filamentNames })
		: SliceState.Current()
}
