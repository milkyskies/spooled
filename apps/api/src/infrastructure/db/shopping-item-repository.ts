import { and, asc, desc, eq, getColumns, gte, ilike, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option, Schema } from "effect"
import { DesignId } from "../../domain/models/design"
import { ShoppingItem, type ShoppingItemId } from "../../domain/models/shopping-item"
import { ShoppingItemAlreadyNeeded } from "../../domain/models/shopping-item-errors"
import { type WorkshopItemId, WorkshopItemLevel } from "../../domain/models/workshop-item"
import { DbError } from "../../domain/repositories/db-error"
import {
	type NewShoppingItem,
	ShoppingItemRepository,
	type ShoppingItemValues,
	type ShoppingItemWriteError,
	type ShoppingListFilter,
} from "../../domain/repositories/shopping-item-repository"
import { rowReaders, violatedConstraint, wrapDbError } from "./query"
import { designTable, shoppingItemNeededNameIndex, shoppingItemTable } from "./schema"

const items = rowReaders(ShoppingItem)
const LockedRow = Schema.Struct({
	...ShoppingItem.fields,
	designId: Schema.OptionFromNullOr(DesignId),
	supplyLevelBefore: Schema.OptionFromNullOr(WorkshopItemLevel),
})
const lockedItems = rowReaders(LockedRow)

const itemColumns = {
	...getColumns(shoppingItemTable),
	designSlug: designTable.slug,
	designName: designTable.name,
}

const toRow = (values: ShoppingItemValues) => ({
	name: values.name,
	count: values.count,
	reason: Option.getOrNull(values.reason),
	where: Option.getOrNull(values.where),
	link: Option.getOrNull(values.link),
	designId: Option.getOrNull(values.designId),
	workshopItemId: Option.getOrNull(values.workshopItemId),
	state: values.state,
	settledAt: Option.getOrNull(values.settledAt),
	expenseId: Option.getOrNull(values.expenseId),
})

// The partial unique index answers instead of a read before the write, so two adds at the same moment cannot leave two needed rows.
const toWriteError =
	(values: ShoppingItemValues) =>
	(error: DbError): ShoppingItemWriteError =>
		Option.contains(violatedConstraint(error), shoppingItemNeededNameIndex)
			? new ShoppingItemAlreadyNeeded({ name: values.name })
			: error

const escapeLike = (text: string) => text.replace(/[\\%_]/gu, (character) => `\\${character}`)

export const ShoppingItemRepositoryLive = Layer.effect(
	ShoppingItemRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const selectItems = () =>
			db
				.select(itemColumns)
				.from(shoppingItemTable)
				.leftJoin(designTable, eq(shoppingItemTable.designId, designTable.id))

		const findAll = (filter: ShoppingListFilter) => {
			const where =
				filter.where === undefined || filter.where.trim() === ""
					? undefined
					: ilike(shoppingItemTable.where, `%${escapeLike(filter.where.trim())}%`)

			if (filter.show === "needed") {
				return items.many(
					selectItems()
						.where(and(eq(shoppingItemTable.state, "needed"), where))
						.orderBy(
							sql`lower(${shoppingItemTable.where}) asc nulls last`,
							asc(shoppingItemTable.createdAt),
							asc(shoppingItemTable.id),
						),
				)
			}

			return items.many(
				selectItems()
					.where(and(gte(shoppingItemTable.settledAt, filter.since), where))
					.orderBy(desc(shoppingItemTable.settledAt), asc(shoppingItemTable.id)),
			)
		}

		const findById = (id: ShoppingItemId) =>
			items.first(selectItems().where(eq(shoppingItemTable.id, id)))

		const lockedSelect = () =>
			db
				.select({
					...itemColumns,
					designId: shoppingItemTable.designId,
					supplyLevelBefore: shoppingItemTable.supplyLevelBefore,
				})
				.from(shoppingItemTable)
				.leftJoin(designTable, eq(shoppingItemTable.designId, designTable.id))

		const toLocked = Option.map(
			({ designId, supplyLevelBefore, ...item }: typeof LockedRow.Type) => ({
				item: new ShoppingItem(item),
				designId,
				supplyLevelBefore,
			}),
		)

		const findForUpdate = (id: ShoppingItemId) =>
			lockedItems
				.first(
					lockedSelect()
						.where(eq(shoppingItemTable.id, id))
						.for("update", { of: shoppingItemTable }),
				)
				.pipe(Effect.map(toLocked))

		const findNeededForUpdate = (name: string) =>
			lockedItems
				.first(
					lockedSelect()
						.where(
							and(
								eq(shoppingItemTable.state, "needed"),
								eq(sql`lower(btrim(${shoppingItemTable.name}))`, name.trim().toLowerCase()),
							),
						)
						.for("update", { of: shoppingItemTable }),
				)
				.pipe(Effect.map(toLocked))

		const findNeededForSupplyUpdate = (id: WorkshopItemId) =>
			lockedItems
				.first(
					lockedSelect()
						.where(
							and(eq(shoppingItemTable.state, "needed"), eq(shoppingItemTable.workshopItemId, id)),
						)
						.for("update", { of: shoppingItemTable }),
				)
				.pipe(Effect.map(toLocked))

		const readBack = (id: ShoppingItemId) =>
			Effect.gen(function* () {
				const found = yield* findById(id)

				if (Option.isNone(found)) {
					return yield* new DbError({ cause: "the written shopping item could not be read back" })
				}

				return found.value
			})

		const insert = (item: NewShoppingItem) =>
			db
				.insert(shoppingItemTable)
				.values({ id: item.id, addedBy: item.addedBy, ...toRow(item) })
				.pipe(
					Effect.mapError((cause) => toWriteError(item)(new DbError({ cause }))),
					Effect.andThen(readBack(item.id)),
				)

		const setSupplyLevelBefore = (id: ShoppingItemId, level: Option.Option<WorkshopItemLevel>) =>
			wrapDbError(
				db
					.update(shoppingItemTable)
					.set({ supplyLevelBefore: Option.getOrNull(level) })
					.where(eq(shoppingItemTable.id, id)),
			).pipe(Effect.asVoid)

		const update = (id: ShoppingItemId, values: ShoppingItemValues) =>
			db
				.update(shoppingItemTable)
				.set({ ...toRow(values), updatedAt: sql`now()` })
				.where(eq(shoppingItemTable.id, id))
				.returning({ id: shoppingItemTable.id })
				.pipe(
					Effect.mapError((cause) => toWriteError(values)(new DbError({ cause }))),
					Effect.flatMap((rows) => (rows.length === 0 ? Effect.succeedNone : findById(id))),
				)

		return ShoppingItemRepository.of({
			findAll,
			findById,
			findForUpdate,
			findNeededForUpdate,
			findNeededForSupplyUpdate,
			insert,
			setSupplyLevelBefore,
			update,
		})
	}),
)
