import { asc, eq, getColumns, sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Layer, Option } from "effect"
import { ListedPrinterSlot, PrinterSlot, type SlotName } from "../../domain/models/printer-slot"
import type { SpoolId } from "../../domain/models/spool"
import { DbError } from "../../domain/repositories/db-error"
import {
	PrinterSlotRepository,
	type SlotState,
} from "../../domain/repositories/printer-slot-repository"
import { rowReaders, wrapDbError } from "./query"
import { filamentTable, printerSlotTable, spoolTable } from "./schema"

const slots = rowReaders(PrinterSlot)
const listedSlots = rowReaders(ListedPrinterSlot)

export const PrinterSlotRepositoryLive = Layer.effect(
	PrinterSlotRepository,
	Effect.gen(function* () {
		const db = yield* makeWithDefaults()

		const findAll = () =>
			listedSlots.many(
				db
					.select({ ...getColumns(printerSlotTable), filamentKey: filamentTable.key })
					.from(printerSlotTable)
					.leftJoin(spoolTable, eq(printerSlotTable.spoolId, spoolTable.id))
					.leftJoin(filamentTable, eq(spoolTable.filamentId, filamentTable.id))
					.orderBy(asc(printerSlotTable.slot)),
			)

		const unload = (spoolId: SpoolId) =>
			wrapDbError(
				db
					.update(printerSlotTable)
					.set({ spoolId: null, emptySince: null, assignment: "manual", updatedAt: sql`now()` })
					.where(eq(printerSlotTable.spoolId, spoolId)),
			).pipe(Effect.asVoid)

		const put = (slot: SlotName, spoolId: Option.Option<SpoolId>) => {
			const choice = {
				spoolId: Option.getOrNull(spoolId),
				emptySince: null,
				assignment: "manual",
				candidateSpoolIds: [],
			}

			return slots
				.first(
					db
						.insert(printerSlotTable)
						.values({ slot, ...choice })
						.onConflictDoUpdate({
							target: printerSlotTable.slot,
							set: { ...choice, updatedAt: sql`now()` },
						})
						.returning(),
				)
				.pipe(
					Effect.flatMap(
						Option.match({
							onNone: () => Effect.fail(new DbError({ cause: "upsert returned no rows" })),
							onSome: (stored) => Effect.succeed(stored),
						}),
					),
				)
		}

		const save = ({ slot, ...state }: SlotState) => {
			const columns = {
				spoolId: Option.getOrNull(state.spoolId),
				reportedMaterial: Option.getOrNull(state.reportedMaterial),
				reportedColourHex: Option.getOrNull(state.reportedColourHex),
				reportedPresetId: Option.getOrNull(state.reportedPresetId),
				reportedAt: Option.getOrNull(state.reportedAt),
				emptySince: Option.getOrNull(state.emptySince),
				assignment: state.assignment,
				candidateSpoolIds: [...state.candidateSpoolIds],
			}

			return wrapDbError(
				db
					.insert(printerSlotTable)
					.values({ slot, ...columns })
					.onConflictDoUpdate({
						target: printerSlotTable.slot,
						set: { ...columns, updatedAt: sql`now()` },
					}),
			).pipe(Effect.asVoid)
		}

		return PrinterSlotRepository.of({ findAll, unload, put, save })
	}),
)
