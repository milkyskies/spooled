import { and, asc, eq } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import type { DesignId } from "../../domain/models/design"
import {
	DesignRender,
	DesignRenderFile,
	type DesignRenderId,
} from "../../domain/models/design-render"
import { DbError } from "../../domain/repositories/db-error"
import { DesignRenderRepository } from "../../domain/repositories/design-render-repository"
import { rowReaders, wrapDbError } from "./query"
import { designRenderTable } from "./schema"

const renders = rowReaders(DesignRender)
const files = rowReaders(DesignRenderFile)

const listed = {
	id: designRenderTable.id,
	caption: designRenderTable.caption,
	contentType: designRenderTable.contentType,
	byteCount: designRenderTable.byteCount,
	createdAt: designRenderTable.createdAt,
}

export const DesignRenderRepositoryLive = Layer.effect(
	DesignRenderRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findByDesign = (designId: DesignId) =>
			renders.many(
				db
					.select(listed)
					.from(designRenderTable)
					.where(eq(designRenderTable.designId, designId))
					.orderBy(asc(designRenderTable.createdAt), asc(designRenderTable.id)),
			)

		const findFile = (designId: DesignId, id: DesignRenderId) =>
			files.first(
				db
					.select()
					.from(designRenderTable)
					.where(and(eq(designRenderTable.designId, designId), eq(designRenderTable.id, id))),
			)

		const add = (render: DesignRenderFile) =>
			renders
				.first(
					db
						.insert(designRenderTable)
						.values({
							id: render.id,
							designId: render.designId,
							caption: Option.getOrNull(render.caption),
							contentType: render.contentType,
							bytes: Buffer.from(render.bytes),
							byteCount: render.bytes.length,
						})
						.returning(listed),
				)
				.pipe(
					Effect.flatMap(
						Option.match({
							onNone: () =>
								Effect.fail(new DbError({ cause: "the stored render was not returned" })),
							onSome: Effect.succeed,
						}),
					),
				)

		const remove = (designId: DesignId, id: DesignRenderId) =>
			wrapDbError(
				db
					.delete(designRenderTable)
					.where(and(eq(designRenderTable.designId, designId), eq(designRenderTable.id, id)))
					.returning({ id: designRenderTable.id }),
			).pipe(Effect.map((removed) => removed.length > 0))

		return DesignRenderRepository.of({ findByDesign, findFile, add, remove })
	}),
)
