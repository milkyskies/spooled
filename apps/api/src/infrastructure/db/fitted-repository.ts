import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { StoredBedPosition, StoredNozzlePosition } from "../../domain/models/fitted"
import { FittedRepository } from "../../domain/repositories/fitted-repository"
import { rowReaders, wrapDbError } from "./query"
import { fittedBedTable, fittedNozzleTable } from "./schema"

const nozzlePositions = rowReaders(StoredNozzlePosition)
const bedPositions = rowReaders(StoredBedPosition)

export const FittedRepositoryLive = Layer.effect(
	FittedRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		// An advisory lock covers a position with no row yet, which row locks cannot.
		const lock = () =>
			wrapDbError(
				db.execute(sql`select pg_advisory_xact_lock(hashtext('fitted'))`).pipe(Effect.asVoid),
			)

		const findNozzles = () => nozzlePositions.many(db.select().from(fittedNozzleTable))

		const findBed = () => bedPositions.many(db.select().from(fittedBedTable))

		// Every position lets its nozzle go before any takes one, so two nozzles can trade places.
		const saveNozzles = (positions: ReadonlyArray<StoredNozzlePosition>) =>
			wrapDbError(
				Effect.gen(function* () {
					yield* db.update(fittedNozzleTable).set({ nozzleId: null })

					for (const { position, ...state } of positions) {
						const columns = {
							nozzleId: Option.getOrNull(state.nozzleId),
							reportedDiameterMm: Option.getOrNull(state.reportedDiameterMm),
							reportedType: Option.getOrNull(state.reportedType),
							reportedSerial: Option.getOrNull(state.reportedSerial),
							reportedWear: Option.getOrNull(state.reportedWear),
							reportedAt: Option.getOrNull(state.reportedAt),
							assignment: state.assignment,
							candidateNozzleIds: [...state.candidateNozzleIds],
						}

						yield* db
							.insert(fittedNozzleTable)
							.values({ position, ...columns })
							.onConflictDoUpdate({
								target: fittedNozzleTable.position,
								set: { ...columns, updatedAt: sql`now()` },
							})
					}
				}),
			)

		const saveBed = ({ position, ...state }: StoredBedPosition) => {
			const columns = {
				bedId: Option.getOrNull(state.bedId),
				reportedId: Option.getOrNull(state.reportedId),
				reportedAt: Option.getOrNull(state.reportedAt),
				assignment: state.assignment,
				candidateBedIds: [...state.candidateBedIds],
			}

			return wrapDbError(
				db
					.insert(fittedBedTable)
					.values({ position, ...columns })
					.onConflictDoUpdate({
						target: fittedBedTable.position,
						set: { ...columns, updatedAt: sql`now()` },
					}),
			).pipe(Effect.asVoid)
		}

		return FittedRepository.of({ lock, findNozzles, findBed, saveNozzles, saveBed })
	}),
)
