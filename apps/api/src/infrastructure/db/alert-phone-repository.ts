import { asc, eq, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Array as Arr, Effect, Layer, Option, Schema } from "effect"
import { type AlertPhoneId, PhoneSubscription } from "../../domain/models/alert-phone"
import { AlertPhoneRepository } from "../../domain/repositories/alert-phone-repository"
import { wrapDbError } from "./query"
import { alertPhoneTable } from "./schema"

const decodeRow = Schema.decodeUnknownEffect(Schema.toCodecJson(PhoneSubscription))

const phoneOf = ({
	id,
	label,
	createdAt,
	endpoint,
	p256dh,
	auth,
}: typeof alertPhoneTable.$inferSelect) =>
	decodeRow({
		id,
		label,
		createdAt: createdAt.toISOString(),
		endpoint,
		keys: { p256dh, auth },
	})

// One row that cannot be read is logged by id alone, because the failure would name the phone's address.
const readRow = (row: typeof alertPhoneTable.$inferSelect) =>
	phoneOf(row).pipe(
		Effect.asSome,
		Effect.catch(() =>
			Effect.logError("A stored alert phone cannot be read", row.id).pipe(
				Effect.as(Option.none<PhoneSubscription>()),
			),
		),
	)

export const AlertPhoneRepositoryLive = Layer.effect(
	AlertPhoneRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const save = ({ id, label, createdAt, endpoint, keys }: PhoneSubscription) =>
			wrapDbError(
				db
					.insert(alertPhoneTable)
					.values({ id, label, createdAt, endpoint, ...keys })
					.onConflictDoUpdate({
						target: alertPhoneTable.endpoint,
						set: { label, ...keys, updatedAt: sql`now()` },
					})
					.returning()
					.pipe(
						Effect.flatMap((rows) => Effect.fromOption(Arr.head(rows))),
						Effect.flatMap(phoneOf),
					),
			)

		const findAll = () =>
			wrapDbError(
				db
					.select()
					.from(alertPhoneTable)
					.orderBy(asc(alertPhoneTable.createdAt), asc(alertPhoneTable.id))
					.pipe(Effect.flatMap(Effect.forEach(readRow)), Effect.map(Arr.getSomes)),
			)

		const remove = (id: AlertPhoneId) =>
			wrapDbError(db.delete(alertPhoneTable).where(eq(alertPhoneTable.id, id))).pipe(Effect.asVoid)

		return AlertPhoneRepository.of({ save, findAll, remove })
	}),
)
