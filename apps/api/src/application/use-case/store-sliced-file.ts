import { DateTime, Effect, Option, Result, Schema } from "effect"
import { PlateId } from "../../domain/models/plate-id"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { type PlateVersion, PlateVersionId } from "../../domain/models/plate-version"
import { maxSlicedFileBytes, SlicedFileId, StoredSlicedFile } from "../../domain/models/sliced-file"
import {
	SlicedFileHasNoModel,
	SlicedFileTooLarge,
	UnsupportedSlicedFile,
} from "../../domain/models/sliced-file-errors"
import { NonBlankText } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { QueueRepository } from "../../domain/repositories/queue-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { modelFingerprint } from "../../domain/services/model-fingerprint"
import { slicedFileFingerprint } from "../../domain/services/sliced-file-fingerprint"

export const StoreSlicedFileInput = Schema.Struct({
	plateId: PlateId,
	filename: Schema.String,
	bytes: Schema.Uint8Array,
	commit: Schema.optionalKey(NonBlankText),
	note: Schema.optionalKey(NonBlankText),
})
export type StoreSlicedFileInput = typeof StoreSlicedFileInput.Type

// What an upload does to the plate's versions.
type VersionChoice =
	| { readonly kind: "begin"; readonly number: number }
	| { readonly kind: "keep"; readonly version: PlateVersion; readonly adoptHash: boolean }

// Only a new model begins a version. A version that has no model yet, such as one entered by hand, takes the first one it is given.
export const chooseVersion = (
	newest: Option.Option<PlateVersion>,
	modelHash: string,
): VersionChoice => {
	if (Option.isNone(newest)) return { kind: "begin", number: 1 }

	const version = newest.value

	if (Option.isNone(version.modelHash)) return { kind: "keep", version, adoptHash: true }

	if (version.modelHash.value === modelHash) {
		return { kind: "keep", version, adoptHash: false }
	}

	return { kind: "begin", number: version.number + 1 }
}

type Fingerprints = { readonly layers: string; readonly model: string }

const fileVersion = (input: StoreSlicedFileInput, fingerprints: Fingerprints) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository
		const ids = yield* IdGenerator
		const [newest] = yield* versions.findByPlate(input.plateId)
		const modelHash = Option.some(fingerprints.model)
		const commit = Option.fromUndefinedOr(input.commit)
		const note = Option.fromUndefinedOr(input.note)
		const choice = chooseVersion(Option.fromUndefinedOr(newest), fingerprints.model)

		if (choice.kind === "begin") {
			const id = PlateVersionId.make(yield* ids.nextId())

			yield* versions.insert({
				id,
				plateId: input.plateId,
				number: choice.number,
				modelHash,
				commit,
				uncommitted: false,
				changed: note,
			})

			return { id, number: choice.number, newVersion: true, settingsOnly: false }
		}

		const { version } = choice

		if (choice.adoptHash) {
			yield* versions.update(version.id, {
				modelHash,
				...(Option.isNone(version.commit) ? { commit } : {}),
				...(Option.isNone(version.changed) ? { changed: note } : {}),
			})
		}

		const settingsOnly =
			version.slices.length > 0 &&
			!version.slices.some((slice) => slice.fingerprint === fingerprints.layers)

		return { id: version.id, number: version.number, newVersion: false, settingsOnly }
	})

const storeUnderVersion = (input: StoreSlicedFileInput, fingerprints: Fingerprints) =>
	Effect.gen(function* () {
		const files = yield* SlicedFileRepository
		const plates = yield* PlateRepository
		const queue = yield* QueueRepository
		const ids = yield* IdGenerator

		// Every change of a plate takes this lock, so two uploads of one plate cannot both begin the same version number.
		yield* queue.lock()

		const plate = yield* plates.findById(input.plateId)

		if (Option.isNone(plate)) {
			return yield* new PlateNotFound({ id: input.plateId })
		}

		const version = yield* fileVersion(input, fingerprints)
		const stored = yield* files.store(
			{ plateId: input.plateId, versionId: version.id },
			{
				id: SlicedFileId.make(yield* ids.nextId()),
				fingerprint: fingerprints.layers,
				modelHash: Option.some(fingerprints.model),
				filename: input.filename,
				bytes: input.bytes,
			},
			DateTime.toDateUtc(yield* DateTime.now),
		)

		return new StoredSlicedFile({
			plateId: input.plateId,
			...stored,
			version: version.number,
			newVersion: version.newVersion,
			settingsOnly: version.settingsOnly,
		})
	})

// The slice upload is the only way a plate version begins. spooled reads the model from the file itself, so no client names it.
export const storeSlicedFile = (
	input: StoreSlicedFileInput,
): Effect.Effect<
	StoredSlicedFile,
	DbError | PlateNotFound | SlicedFileTooLarge | UnsupportedSlicedFile | SlicedFileHasNoModel,
	| PlateRepository
	| PlateVersionRepository
	| QueueRepository
	| SlicedFileRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		if (input.bytes.length > maxSlicedFileBytes) {
			return yield* new SlicedFileTooLarge({ maxBytes: maxSlicedFileBytes })
		}

		const fingerprint = slicedFileFingerprint(input.bytes)

		if (Option.isNone(fingerprint)) {
			return yield* new UnsupportedSlicedFile({
				reason: "it has no plate G-code inside, so it was not sliced.",
			})
		}

		const model = modelFingerprint(input.bytes)

		if (Result.isFailure(model)) {
			return yield* new SlicedFileHasNoModel({ reason: model.failure })
		}

		return yield* transactor.run(
			storeUnderVersion(input, { layers: fingerprint.value, model: model.success }),
		)
	}).pipe(Effect.withSpan("storeSlicedFile", { attributes: { "plate.id": input.plateId } }))
