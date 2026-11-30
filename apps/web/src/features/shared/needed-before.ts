import type { Design } from "@/models/design"
import type { Plate } from "@/models/plate"
import type { NeededBeforePlate } from "@/models/task"

export interface PlateChoices {
	readonly own: ReadonlyArray<Plate>
	readonly others: ReadonlyArray<{
		readonly designSlug: string
		readonly designName: string
		readonly plates: ReadonlyArray<Plate>
	}>
}

const nameOf = (designs: ReadonlyArray<Design>, slug: string) =>
	designs.find((design) => design.slug === slug)?.name ?? slug

// A plate of another design is named with its design, because plates of two designs can share a name.
export const neededBeforeText = (
	plate: NeededBeforePlate,
	taskDesignSlug: string | undefined,
	designs: ReadonlyArray<Design>,
) =>
	plate.designSlug === taskDesignSlug
		? `Needed before ${plate.name}`
		: `Needed before ${plate.name} of ${nameOf(designs, plate.designSlug)}`

// Plates of a retired design are left out unless they are chosen, so a link can always be removed.
export const plateChoices = (
	plates: ReadonlyArray<Plate>,
	designs: ReadonlyArray<Design>,
	ownSlug: string | undefined,
	chosen: ReadonlySet<string>,
): PlateChoices => {
	const retired = new Set(
		designs.filter((design) => design.status === "retired").map((design) => design.slug),
	)
	const others = plates.filter(
		(plate) =>
			plate.designSlug !== ownSlug && (!retired.has(plate.designSlug) || chosen.has(plate.id)),
	)
	const slugs = [...new Set(others.map((plate) => plate.designSlug))]

	return {
		own: plates.filter((plate) => plate.designSlug === ownSlug),
		others: slugs
			.map((designSlug) => ({
				designSlug,
				designName: nameOf(designs, designSlug),
				plates: others.filter((plate) => plate.designSlug === designSlug),
			}))
			.toSorted((left, right) => left.designName.localeCompare(right.designName)),
	}
}

export const togglePlate = (ids: ReadonlyArray<string>, id: string): ReadonlyArray<string> =>
	ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]

export const samePlates = (left: ReadonlyArray<string>, right: ReadonlyArray<string>) =>
	left.length === right.length && left.every((id) => right.includes(id))
