import { Effect, Option } from "effect"
import type { PlateId } from "../../domain/models/plate-id"
import type { PlateVersionId } from "../../domain/models/plate-version"
import type { PrintJobId } from "../../domain/models/print-job-id"
import type { SlicedFileId } from "../../domain/models/sliced-file"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"

// The print joins the version its run was pinned to, or else the version that was newest when it started. A print from before the plate's first version joins none. A pinned run printed its version's newest file, not the plate's, so the print is linked to that file. A run that saved the file it printed keeps that file.
export const joinPlateVersion = (print: {
	readonly plateId: PlateId
	readonly printJobId: PrintJobId
	readonly startedAt: Date
	readonly pinned: Option.Option<PlateVersionId>
	readonly savedFile: Option.Option<SlicedFileId>
}) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const found = yield* versions.findByPlate(print.plateId)
		const pinned = found.find((version) => Option.contains(print.pinned, version.id))
		const current = pinned ?? found.find((version) => version.createdAt <= print.startedAt)

		if (current === undefined) return

		yield* versions.linkPrint(print.printJobId, current.id)

		if (Option.isSome(print.savedFile)) return

		const printed = pinned?.slices.find((slice) => slice.slicedAt <= print.startedAt)

		if (printed === undefined) return

		yield* (yield* SlicedFileRepository).linkJob(print.printJobId, printed.fileId)
	})
