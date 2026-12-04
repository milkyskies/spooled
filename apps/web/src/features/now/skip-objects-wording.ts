import type { PlateObject } from "@/models/plate-objects"

// Copies of one part share a name, so each copy gets its place among them: "hook.stl 2 of 4".
export const objectLabels = (objects: ReadonlyArray<PlateObject>): ReadonlyMap<number, string> => {
	const counts = new Map<string, number>()

	for (const object of objects) counts.set(object.name, (counts.get(object.name) ?? 0) + 1)

	const seen = new Map<string, number>()

	return new Map(
		objects.map((object) => {
			const total = counts.get(object.name) ?? 1
			const place = (seen.get(object.name) ?? 0) + 1

			seen.set(object.name, place)

			return [object.id, total === 1 ? object.name : `${object.name} ${place} of ${total}`]
		}),
	)
}

// True when the chosen objects are every one the printer still prints. Studio turns that skip into a stop, so the sheet sends nothing.
export const leavesNothing = (objects: ReadonlyArray<PlateObject>, chosen: ReadonlySet<number>) =>
	objects.filter((object) => !object.skipped).every((object) => chosen.has(object.id))

export const confirmText = (labels: ReadonlyArray<string>) =>
	labels.length === 1
		? `Skip ${labels[0]}? The printer will not print it. This cannot be undone.`
		: `Skip ${labels.join(", ")}? The printer will not print them. This cannot be undone.`
