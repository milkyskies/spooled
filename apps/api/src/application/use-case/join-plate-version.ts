import { Effect } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import type { PrintJobId } from "../../domain/models/print-job-id"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"

// The print joins the version that was newest when it started. A print from before the plate's first version joins none.
export const joinPlateVersion = (print: {
	readonly plateId: PlateId
	readonly printJobId: PrintJobId
	readonly startedAt: Date
}) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const found = yield* versions.findByPlate(print.plateId)
		const current = found.find((version) => version.createdAt <= print.startedAt)

		if (current === undefined) return

		yield* versions.linkPrint(print.printJobId, current.id)
	})
