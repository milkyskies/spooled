import { Context, type Effect, type Option } from "effect"
import type { ListedPrinterSlot, PrinterSlot, SlotName } from "../models/printer-slot"
import type { SpoolId } from "../models/spool"
import type { DbError } from "./db-error"

export type SlotState = Pick<
	PrinterSlot,
	| "slot"
	| "spoolId"
	| "reportedMaterial"
	| "reportedColourHex"
	| "reportedPresetId"
	| "reportedAt"
	| "emptySince"
	| "assignment"
	| "candidateSpoolIds"
>

export class PrinterSlotRepository extends Context.Service<
	PrinterSlotRepository,
	{
		// Ordered by slot name. A slot appears once a spool has been loaded into it or the printer has reported it.
		readonly findAll: () => Effect.Effect<ReadonlyArray<ListedPrinterSlot>, DbError>
		// Empties whichever slot holds the spool.
		readonly unload: (spoolId: SpoolId) => Effect.Effect<void, DbError>
		// Records a manual choice. Creates the slot or replaces what it holds, and keeps what the printer reported.
		readonly put: (
			slot: SlotName,
			spoolId: Option.Option<SpoolId>,
		) => Effect.Effect<PrinterSlot, DbError>
		// Creates the slot or replaces the whole of its state.
		readonly save: (state: SlotState) => Effect.Effect<void, DbError>
	}
>()("PrinterSlotRepository") {}
