import { and, asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import { WorkshopItem, type WorkshopItemId } from "../../domain/models/workshop-item"
import { DbError } from "../../domain/repositories/db-error"
import {
	type NewWorkshopItem,
	type WorkshopItemFilter,
	WorkshopItemRepository,
	type WorkshopItemValues,
	type WorkshopItemWriteError,
} from "../../domain/repositories/workshop-item-repository"
import { rowReaders, violatedConstraint } from "./query"
import { workshopItemExpenseKey, workshopItemNameIndex, workshopItemTable } from "./schema"

const items = rowReaders(WorkshopItem)

const toRow = (values: WorkshopItemValues) => ({
	kind: values.kind,
	name: values.name,
	place: Option.getOrNull(values.place),
	note: Option.getOrNull(values.note),
	level: Option.getOrNull(values.level),
	expenseId: Option.getOrNull(values.expenseId),
})

// The constraints answer instead of a read before the write, so two writes at the same moment cannot both pass.
const toWriteError =
	(values: WorkshopItemValues) =>
	(error: DbError): WorkshopItemWriteError => {
		const constraint = violatedConstraint(error)

		if (Option.contains(constraint, workshopItemNameIndex)) {
			return new DuplicateWorkshopItemName({ name: values.name })
		}

		if (Option.contains(constraint, workshopItemExpenseKey) && Option.isSome(values.expenseId)) {
			return new ExpenseNotFound({ id: values.expenseId.value })
		}

		return error
	}

export const WorkshopItemRepositoryLive = Layer.effect(
	WorkshopItemRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = (filter: WorkshopItemFilter) =>
			items.many(
				db
					.select()
					.from(workshopItemTable)
					.where(
						and(
							filter.kind && eq(workshopItemTable.kind, filter.kind),
							filter.level && eq(workshopItemTable.level, filter.level),
						),
					)
					.orderBy(asc(sql`lower(${workshopItemTable.name})`), asc(workshopItemTable.id)),
			)

		const findForUpdate = (id: WorkshopItemId) =>
			items.first(
				db.select().from(workshopItemTable).where(eq(workshopItemTable.id, id)).for("update"),
			)

		const insert = (item: NewWorkshopItem) =>
			Effect.gen(function* () {
				const inserted = yield* items
					.first(
						db
							.insert(workshopItemTable)
							.values({ id: item.id, ...toRow(item) })
							.returning(),
					)
					.pipe(Effect.mapError(toWriteError(item)))

				if (Option.isNone(inserted)) {
					return yield* new DbError({ cause: "the insert returned no workshop item" })
				}

				return inserted.value
			})

		const update = (id: WorkshopItemId, values: WorkshopItemValues) =>
			items
				.first(
					db
						.update(workshopItemTable)
						.set({ ...toRow(values), updatedAt: sql`now()` })
						.where(eq(workshopItemTable.id, id))
						.returning(),
				)
				.pipe(Effect.mapError(toWriteError(values)))

		const remove = (id: WorkshopItemId) =>
			items.first(db.delete(workshopItemTable).where(eq(workshopItemTable.id, id)).returning())

		return WorkshopItemRepository.of({ findAll, findForUpdate, insert, update, remove })
	}),
)
