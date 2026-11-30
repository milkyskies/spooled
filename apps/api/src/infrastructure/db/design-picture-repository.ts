import { eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer } from "effect"
import type { DesignId } from "../../domain/models/design"
import { DesignPicture } from "../../domain/models/design-picture"
import { DesignPictureRepository } from "../../domain/repositories/design-picture-repository"
import { rowReaders, wrapDbError } from "./query"
import { designPictureTable } from "./schema"

const pictures = rowReaders(DesignPicture)

export const DesignPictureRepositoryLive = Layer.effect(
	DesignPictureRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const find = (designId: DesignId) =>
			pictures.first(
				db.select().from(designPictureTable).where(eq(designPictureTable.designId, designId)),
			)

		const put = (picture: DesignPicture) => {
			const stored = { contentType: picture.contentType, bytes: Buffer.from(picture.bytes) }

			return wrapDbError(
				db
					.insert(designPictureTable)
					.values({ ...stored, designId: picture.designId })
					.onConflictDoUpdate({
						target: designPictureTable.designId,
						set: { ...stored, updatedAt: sql`now()` },
					}),
			).pipe(Effect.asVoid)
		}

		const remove = (designId: DesignId) =>
			wrapDbError(
				db
					.delete(designPictureTable)
					.where(eq(designPictureTable.designId, designId))
					.returning({ designId: designPictureTable.designId }),
			).pipe(Effect.map((removed) => removed.length > 0))

		return DesignPictureRepository.of({ find, put, remove })
	}),
)
