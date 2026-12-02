import { and, asc, desc, eq, inArray, isNull, like, lte, ne, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Schema } from "effect"
import { Alert, AlertDelivery, type AlertState, AlertSubject } from "../../domain/models/alert"
import { AlertRepository } from "../../domain/repositories/alert-repository"
import { wrapDbError } from "./query"
import { alertTable } from "./schema"

const subjectColumn = Schema.toCodecJson(AlertSubject)
const deliveryColumn = Schema.toCodecJson(AlertDelivery)

const Row = Schema.Struct({
	...Alert.fields,
	subject: subjectColumn,
	createdAt: Schema.Date,
	dueAt: Schema.OptionFromNullOr(Schema.Date),
	delivery: deliveryColumn,
})

const decodeRow = Schema.decodeUnknownEffect(Row)

// One row that cannot be read is logged and left in the table, so it does not hide the other alerts.
const readRow = (row: typeof alertTable.$inferSelect) =>
	decodeRow(row).pipe(
		Effect.asSome,
		Effect.catch((error) =>
			Effect.logError("A stored alert cannot be read", row.id, error).pipe(
				Effect.as(Option.none<Alert>()),
			),
		),
	)

const readRows = (rows: ReadonlyArray<typeof alertTable.$inferSelect>) =>
	Effect.forEach(rows, readRow).pipe(Effect.map(Arr.getSomes))

const stateOf = (delivery: AlertDelivery) =>
	AlertDelivery.match(delivery, {
		Waiting: (): AlertState => "Waiting",
		Held: () => "Held",
		Sending: () => "Sending",
		Sent: () => "Sent",
		Summarised: () => "Summarised",
		NotSent: () => "NotSent",
	})

const deliveryColumns = ({ delivery, dueAt }: Pick<Alert, "delivery" | "dueAt">) =>
	Schema.encodeEffect(deliveryColumn)(delivery).pipe(
		Effect.map((encoded) => ({
			state: stateOf(delivery),
			delivery: encoded,
			dueAt: Option.getOrNull(dueAt),
		})),
	)

export const AlertRepositoryLive = Layer.effect(
	AlertRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const open = isNull(alertTable.closedAt)

		const insert = (alert: Alert) =>
			wrapDbError(
				Effect.all([
					Schema.encodeEffect(subjectColumn)(alert.subject),
					deliveryColumns(alert),
				]).pipe(
					Effect.flatMap(([subject, columns]) =>
						db
							.insert(alertTable)
							.values({
								id: alert.id,
								key: alert.key,
								subject,
								createdAt: alert.createdAt,
								...columns,
							})
							.onConflictDoNothing(),
					),
				),
			).pipe(Effect.asVoid)

		const findOpen = (key: string) =>
			wrapDbError(
				db
					.select()
					.from(alertTable)
					.where(and(eq(alertTable.key, key), open))
					.pipe(Effect.flatMap(readRows), Effect.map(Arr.head)),
			)

		const findDue = (now: Date) =>
			wrapDbError(
				db
					.select()
					.from(alertTable)
					.where(lte(alertTable.dueAt, now))
					.orderBy(asc(alertTable.dueAt), asc(alertTable.createdAt))
					.pipe(Effect.flatMap(readRows)),
			)

		const findHeld = () =>
			wrapDbError(
				db
					.select()
					.from(alertTable)
					.where(eq(alertTable.state, stateOf(AlertDelivery.cases.Held.make({}))))
					.orderBy(asc(alertTable.createdAt), asc(alertTable.id))
					.pipe(Effect.flatMap(readRows)),
			)

		const findLatest = (limit: number) =>
			wrapDbError(
				db
					.select()
					.from(alertTable)
					.orderBy(desc(alertTable.createdAt), desc(alertTable.id))
					.limit(limit)
					.pipe(Effect.flatMap(readRows)),
			)

		const findByIds: AlertRepository["Service"]["findByIds"] = (ids) => {
			if (ids.length === 0) return Effect.succeed([])

			return wrapDbError(
				db
					.select()
					.from(alertTable)
					.where(inArray(alertTable.id, [...ids]))
					.pipe(Effect.flatMap(readRows)),
			)
		}

		const saveSubject: AlertRepository["Service"]["saveSubject"] = (id, subject, readyAt) =>
			wrapDbError(
				Schema.encodeEffect(subjectColumn)(subject).pipe(
					Effect.flatMap((encoded) =>
						db
							.update(alertTable)
							.set({
								subject: encoded,
								// The sender decides the timing of an alert it has taken up.
								dueAt: sql`case when ${alertTable.state} = 'Waiting' then ${sql.param(readyAt, alertTable.dueAt)} else ${alertTable.dueAt} end`,
								updatedAt: sql`now()`,
							})
							.where(eq(alertTable.id, id)),
					),
				),
			).pipe(Effect.asVoid)

		const saveDelivery: AlertRepository["Service"]["saveDelivery"] = (alert) =>
			wrapDbError(
				deliveryColumns(alert).pipe(
					Effect.flatMap((columns) =>
						db
							.update(alertTable)
							.set({ ...columns, updatedAt: sql`now()` })
							.where(eq(alertTable.id, alert.id)),
					),
				),
			).pipe(Effect.asVoid)

		const close: AlertRepository["Service"]["close"] = (prefix, except) =>
			wrapDbError(
				db
					.update(alertTable)
					.set({ closedAt: sql`now()`, updatedAt: sql`now()` })
					.where(
						and(
							open,
							like(alertTable.key, `${prefix}%`),
							Option.getOrUndefined(Option.map(except, (key) => ne(alertTable.key, key))),
						),
					),
			).pipe(Effect.asVoid)

		return AlertRepository.of({
			insert,
			findOpen,
			findDue,
			findHeld,
			findLatest,
			findByIds,
			saveSubject,
			saveDelivery,
			close,
		})
	}),
)
