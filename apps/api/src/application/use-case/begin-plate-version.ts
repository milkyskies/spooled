import { Effect, Option, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { BeganPlateVersion, PlateVersionId } from "../../domain/models/plate-version"
import { NonBlankText } from "../../domain/models/values"
import { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"

export const BeginPlateVersionInput = Schema.Struct({
	plateId: PlateId,
	commit: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({ description: "The commit the plate's files are at." }),
	),
	uncommitted: Schema.optionalKey(
		Schema.Boolean.annotate({
			description: "True when files were changed but not committed. Defaults to false.",
		}),
	),
	changed: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({
			description:
				"What changed since the previous version, in one or two sentences, written by the assistant that made the change.",
		}),
	),
})
export type BeginPlateVersionInput = typeof BeginPlateVersionInput.Type

const storeVersion = (input: BeginPlateVersionInput) =>
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const versions = yield* PlateVersionRepository
		const queue = yield* QueueRepository
		const running = yield* RunningPrintRepository
		const ids = yield* IdGenerator

		// Every change of a plate takes this lock, so two slices of one plate are told apart.
		yield* queue.lock()

		const plate = yield* plates.findById(input.plateId)

		if (Option.isNone(plate)) {
			return yield* new PlateNotFound({ id: input.plateId })
		}

		const [newest] = yield* versions.findByPlate(input.plateId)
		// A run of the plate counts as a print of the newest version until its job is recorded, even when it has ended, because its row stays until the job is recorded. A slice made meanwhile cannot replace that version.
		const underway = (yield* running.findAll()).some(({ run }) =>
			Option.exists(run.plateName, (name) => name === plate.value.name),
		)
		const fields = {
			commit: input.commit,
			uncommitted: input.uncommitted ?? false,
			changed: input.changed,
		}

		// A version no print started on is replaced, so ten tries in the slicer leave one version.
		const id = yield* Option.match(Option.fromNullishOr(newest), {
			onNone: () => Effect.succeedNone,
			onSome: (found) =>
				found.printJobIds.length === 0 && !underway
					? versions.update(found.id, fields).pipe(Effect.as(Option.some(found.id)))
					: Effect.succeedNone,
		})
		const began = Option.isNone(id)
		const versionId = yield* Option.match(id, {
			onSome: Effect.succeed,
			onNone: () =>
				Effect.gen(function* () {
					const next = PlateVersionId.make(yield* ids.nextId())

					yield* versions.insert({
						...fields,
						id: next,
						plateId: input.plateId,
						number: (newest?.number ?? 0) + 1,
					})

					return next
				}),
		})
		const version = yield* versions.findById(versionId)

		if (Option.isNone(version)) {
			return yield* new DbError({ cause: "the stored plate version could not be read back" })
		}

		return new BeganPlateVersion({ version: version.value, began })
	})

export const beginPlateVersion = (input: BeginPlateVersionInput) =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(storeVersion(input))
	}).pipe(Effect.withSpan("beginPlateVersion", { attributes: { "plate.id": input.plateId } }))
