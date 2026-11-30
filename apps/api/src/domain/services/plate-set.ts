import { Option } from "effect"
import type { PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { ProductId } from "../models/product"

// Successful runs of each plate in one product's set, counted since the set last grew.
export type PlateRuns = ReadonlyMap<PlateId, number>

// Every plate that goes into one item of the product.
export const plateSet = (
	plates: ReadonlyArray<PlateRecord>,
	productId: ProductId,
): ReadonlyArray<PlateRecord> =>
	plates.filter((plate) => plate.outputs.some((output) => output.productId === productId))

const joinedAt = (plate: PlateRecord): Date =>
	Option.getOrElse(plate.outputsChangedAt, () => plate.createdAt)

// Runs before the newest plate joined cannot be matched with runs of it, so counting starts over there.
export const setStartedAt = (set: ReadonlyArray<PlateRecord>): Date =>
	new Date(Math.max(...set.map((plate) => joinedAt(plate).getTime())))

// A run set is complete once every plate in it has been printed, so the least printed plate decides.
const completeRuns = (set: ReadonlyArray<PlateRecord>, runs: PlateRuns): number =>
	set.length === 0 ? 0 : Math.min(...set.map((plate) => runs.get(plate.id) ?? 0))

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

// Items whose part from this plate is already printed and waits for the rest of the set.
export const itemsWaiting = ({ plateId, set, quantity, runs }: SetCount): number =>
	((runs.get(plateId) ?? 0) - completeRuns(set, runs)) * quantity
