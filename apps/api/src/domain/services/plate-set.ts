import type { PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { PrintJobId } from "../models/print-job-id"
import type { ProductId } from "../models/product"

// Successful runs of each plate in one product's set, counted since the set last grew.
export type PlateRuns = ReadonlyMap<PlateId, number>

// The way a plate makes a product, or undefined when the plate does not list it.
export const wayOf = (plate: PlateRecord, productId: ProductId): number | undefined =>
	plate.outputs.find((output) => output.productId === productId)?.way

// The ways a product can be made, the lowest first.
export const waysOf = (
	plates: ReadonlyArray<PlateRecord>,
	productId: ProductId,
): ReadonlyArray<number> =>
	Array.from(new Set(plates.flatMap((plate) => wayOf(plate, productId) ?? []))).toSorted(
		(a, b) => a - b,
	)

// Every plate that goes into one item of the product made in one way.
export const plateSet = (
	plates: ReadonlyArray<PlateRecord>,
	productId: ProductId,
	way: number,
): ReadonlyArray<PlateRecord> => plates.filter((plate) => wayOf(plate, productId) === way)

const joinedAt = (plate: PlateRecord, productId: ProductId): Date =>
	plate.outputs.find((output) => output.productId === productId)?.joinedAt ?? plate.createdAt

// Runs before the newest plate joined the set cannot be matched with runs of it, so counting starts over there. A plate joins a set only by listing the product in that way, so moving another product of the plate does not move this start.
export const setStartedAt = (set: ReadonlyArray<PlateRecord>, productId: ProductId): Date =>
	new Date(Math.max(...set.map((plate) => joinedAt(plate, productId).getTime())))

// A run set is complete once every plate in it has been printed, so the least printed plate decides.
const completeRuns = (set: ReadonlyArray<PlateRecord>, runs: PlateRuns): number =>
	set.length === 0 ? 0 : Math.min(...set.map((plate) => runs.get(plate.id) ?? 0))

// True while some plate of the set has printed more often than the least printed one, so the set holds a part that waits for the rest.
export const hasUnfinishedSet = (set: ReadonlyArray<PlateRecord>, runs: PlateRuns): boolean =>
	set.some((plate) => (runs.get(plate.id) ?? 0) > completeRuns(set, runs))

type SetCount = {
	readonly plateId: PlateId
	readonly set: ReadonlyArray<PlateRecord>
	// How many items each plate of the set lists, which is the same on all of them.
	readonly quantity: number
	readonly runs: PlateRuns
}

// Items that one more run of the plate would finish.
export const itemsFinishedByRun = ({ plateId, set, quantity, runs }: SetCount): number => {
	const after = new Map(runs).set(plateId, (runs.get(plateId) ?? 0) + 1)

	return (completeRuns(set, after) - completeRuns(set, runs)) * quantity
}

// Parts of this plate already printed that wait for the rest of the set.
export const partsWaiting = (
	plateId: PlateId,
	set: ReadonlyArray<PlateRecord>,
	runs: PlateRuns,
): number => (runs.get(plateId) ?? 0) - completeRuns(set, runs)

// Items whose part from this plate is already printed and waits for the rest of the set.
export const itemsWaiting = ({ plateId, set, quantity, runs }: SetCount): number =>
	partsWaiting(plateId, set, runs) * quantity

// One recorded print of a plate in a set, as far as the count of the set can tell.
export type SetRun = {
	readonly id: PrintJobId
	readonly plateId: PlateId
	readonly createdAt: Date
	readonly success: boolean
	readonly stock: boolean
}

// The items each run of one kind finished, when the runs are counted in the order they were recorded and the run that brings the set to one more complete round gets its items. A run recorded before the set last grew finishes nothing here.
const itemsHeld = (
	set: ReadonlyArray<PlateRecord>,
	productId: ProductId,
	quantity: number,
	runs: ReadonlyArray<SetRun>,
	{ stock }: { readonly stock: boolean },
): ReadonlyMap<PrintJobId, number> => {
	const startedAt = setStartedAt(set, productId).getTime()
	const counted = runs
		.filter((run) => run.success && run.stock === stock && run.createdAt.getTime() >= startedAt)
		.toSorted(
			(left, right) =>
				left.createdAt.getTime() - right.createdAt.getTime() || left.id.localeCompare(right.id),
		)
	const held = new Map<PrintJobId, number>()
	const printed = new Map<PlateId, number>()

	for (const run of counted) {
		const before = completeRuns(set, printed)

		printed.set(run.plateId, (printed.get(run.plateId) ?? 0) + 1)

		const finished = completeRuns(set, printed) - before

		if (finished > 0) held.set(run.id, finished * quantity)
	}

	return held
}

// How many items each run of the set finishes more or less once the runs are as `after` says instead of as `before` says, for stock runs and every other run alike. A run absent from the result changes nothing.
export const itemsMoved = (
	set: ReadonlyArray<PlateRecord>,
	productId: ProductId,
	quantity: number,
	{
		before,
		after,
	}: { readonly before: ReadonlyArray<SetRun>; readonly after: ReadonlyArray<SetRun> },
): ReadonlyMap<PrintJobId, number> => {
	const moved = new Map<PrintJobId, number>()

	for (const stock of [true, false]) {
		const was = itemsHeld(set, productId, quantity, before, { stock })
		const now = itemsHeld(set, productId, quantity, after, { stock })

		for (const id of new Set([...was.keys(), ...now.keys()])) {
			const change = (now.get(id) ?? 0) - (was.get(id) ?? 0)

			if (change !== 0) moved.set(id, (moved.get(id) ?? 0) + change)
		}
	}

	return moved
}
