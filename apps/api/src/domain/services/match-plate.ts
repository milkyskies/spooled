import { Data, Option } from "effect"
import type { DesignId } from "../models/design"
import type { PlateRecord } from "../models/plate"

export type PlateMatch = Data.TaggedEnum<{
	Unmatched: Record<never, never>
	Matched: { readonly plate: PlateRecord }
	// Several designs have a plate of this name, and nothing says which one ran.
	Ambiguous: { readonly name: string; readonly designSlugs: ReadonlyArray<string> }
}>
export const PlateMatch = Data.taggedEnum<PlateMatch>()

// Finds the plate a job's plate name means, among the plates of the job's design when it names one.
export const matchPlate = (
	named: ReadonlyArray<PlateRecord>,
	{ name, designId }: { readonly name: string; readonly designId: Option.Option<DesignId> },
): PlateMatch => {
	const candidates = named.filter(
		(plate) =>
			plate.name === name &&
			Option.match(designId, { onNone: () => true, onSome: (id) => plate.designId === id }),
	)
	const [first, second] = candidates

	if (first === undefined) return PlateMatch.Unmatched()

	if (second === undefined) return PlateMatch.Matched({ plate: first })

	return PlateMatch.Ambiguous({ name, designSlugs: candidates.map((plate) => plate.designSlug) })
}
