import { Effect } from "effect"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { itemsFinishedByRun, plateSet } from "../../domain/services/plate-set"
import { readPlateRuns } from "./read-plate-runs"

// The items a run of the plate finishes, read before that run is stored. A product made from several plates comes out only when the run completes its set.
export const readPlateOutputs = (plate: PlateRecord, runKind: { readonly forStock: boolean }) =>
	Effect.gen(function* () {
		const repository = yield* PlateRepository
		const plates = yield* repository.findAll({})
		const finished = yield* Effect.forEach(plate.outputs, ({ productId, quantity, way }) =>
			readPlateRuns(plates, productId, way, runKind).pipe(
				Effect.map((runs) => ({
					productId,
					quantity: itemsFinishedByRun({
						plateId: plate.id,
						set: plateSet(plates, productId, way),
						quantity,
						runs,
					}),
				})),
			),
		)

		return finished.filter((output) => output.quantity > 0)
	})
