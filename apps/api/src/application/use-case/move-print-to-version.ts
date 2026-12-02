import { Effect, Option, Schema } from "effect"
import { PlateVersionId } from "../../domain/models/plate-version"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { PrintOfAnotherPlate } from "../../domain/models/print-of-another-plate"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { requirePlateVersion } from "./require-plate-version"

export const MovePrintToVersionInput = Schema.Struct({
	printJobId: PrintJobId,
	versionId: PlateVersionId.annotate({
		description:
			"The version the print belongs to. It must be a version of the plate the print ran.",
	}),
})
export type MovePrintToVersionInput = typeof MovePrintToVersionInput.Type

export const movePrintToVersion = (input: MovePrintToVersionInput) =>
	Effect.gen(function* () {
		const printJobs = yield* PrintJobRepository
		const versions = yield* PlateVersionRepository
		const version = yield* requirePlateVersion(input.versionId)
		const job = yield* printJobs.findById(input.printJobId)

		if (Option.isNone(job)) {
			return yield* new PrintJobNotFound({ id: input.printJobId })
		}

		if (!Option.contains(job.value.plateId, version.plateId)) {
			return yield* new PrintOfAnotherPlate(input)
		}

		yield* versions.linkPrint(input.printJobId, input.versionId)

		return yield* requirePlateVersion(input.versionId)
	}).pipe(Effect.withSpan("movePrintToVersion", { attributes: { "print.id": input.printJobId } }))
