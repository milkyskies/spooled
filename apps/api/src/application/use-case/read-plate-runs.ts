import { Effect } from "effect"
import type { PlateRecord } from "../../domain/models/plate"
import type { ProductId } from "../../domain/models/product"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { plateSet, setStartedAt } from "../../domain/services/plate-set"

// Parts printed for stock make items only with each other, as do parts printed for anything else. The product must be on at least one of the plates.
export const readPlateRuns = (
	plates: ReadonlyArray<PlateRecord>,
	productId: ProductId,
	way: number,
	{ forStock }: { readonly forStock: boolean },
) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const set = plateSet(plates, productId, way)

		return yield* printJobs.countPlateRuns({
			plateIds: set.map((plate) => plate.id),
			recordedFrom: setStartedAt(set, productId),
			forStock,
		})
	})
