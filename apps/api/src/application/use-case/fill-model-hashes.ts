import { Effect, Option, Result } from "effect"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { modelFingerprint } from "../../domain/services/model-fingerprint"

// Works out the model fingerprint of every kept file that lacks one, then gives each version the fingerprint of its newest file. Versions made before spooled read the model held the hash of fab's STEP files, which no upload can match, so they are replaced. Nothing is deleted. A file whose model cannot be read keeps no fingerprint and is tried again at the next start.
export const fillModelHashes = Effect.gen(function* () {
	const files = yield* SlicedFileRepository
	const versions = yield* PlateVersionRepository

	yield* Effect.forEach(
		yield* files.findWithoutModelHash(),
		(id) =>
			Effect.gen(function* () {
				const file = yield* files.find(id)

				if (Option.isNone(file)) return

				const model = modelFingerprint(file.value.bytes)

				if (Result.isFailure(model)) {
					return yield* Effect.logWarning(
						`no model fingerprint for a kept file: ${model.failure}`,
					).pipe(Effect.annotateLogs({ slicedFileId: id }))
				}

				yield* files.setModelHash(id, model.success)
			}),
		{ discard: true },
	)

	const changed = yield* versions.fillModelHashes()

	yield* Effect.logInfo("filled the model fingerprints of plate versions").pipe(
		Effect.annotateLogs({ versions: changed }),
	)
}).pipe(Effect.withSpan("fillModelHashes"))
