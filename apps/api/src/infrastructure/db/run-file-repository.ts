import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import { type CloudFileFailure, RunFile } from "../../domain/models/run-file"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { rowReaders, wrapDbError } from "./query"
import { runFileTable } from "./schema"

const files = rowReaders(RunFile)
const filamentsColumn = Schema.encodeSync(Schema.toCodecJson(RunFile.fields.filaments))

export const RunFileRepositoryLive = Layer.effect(
	RunFileRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const find = (firstSeenAt: Date) =>
			files.first(
				db
					.select({
						firstSeenAt: runFileTable.firstSeenAt,
						slicedFileId: runFileTable.slicedFileId,
						plateVersionId: runFileTable.plateVersionId,
						filaments: runFileTable.filaments,
						seconds: runFileTable.seconds,
						attempts: runFileTable.attempts,
						failure: runFileTable.failure,
					})
					.from(runFileTable)
					.where(eq(runFileTable.firstSeenAt, firstSeenAt)),
			)

		const saveFetched: RunFileRepository["Service"]["saveFetched"] = (firstSeenAt, file, at) => {
			const fetched = {
				slicedFileId: file.slicedFileId,
				plateVersionId: Option.getOrNull(file.plateVersionId),
				filaments: filamentsColumn(file.filaments),
				seconds: Option.getOrNull(file.seconds),
				failure: null,
				updatedAt: at,
			}

			return wrapDbError(
				db
					.insert(runFileTable)
					.values({ firstSeenAt, ...fetched })
					.onConflictDoUpdate({ target: runFileTable.firstSeenAt, set: fetched }),
			).pipe(Effect.asVoid)
		}

		const saveFailure = (firstSeenAt: Date, kind: CloudFileFailure, at: Date) =>
			wrapDbError(
				db
					.insert(runFileTable)
					.values({ firstSeenAt, attempts: 1, failure: kind, updatedAt: at })
					.onConflictDoUpdate({
						target: runFileTable.firstSeenAt,
						set: { attempts: sql`${runFileTable.attempts} + 1`, failure: kind, updatedAt: at },
					}),
			).pipe(Effect.asVoid)

		return RunFileRepository.of({ find, saveFetched, saveFailure })
	}),
)
