import { Context, type Effect, type Option } from "effect"
import type { ListedPrinterSlot, PrinterSlot, SlotName } from "../models/printer-slot"
import type { SpoolId } from "../models/spool"
import type { DbError } from "./db-error"

export class PrinterSlotRepository extends Context.Service<
	PrinterSlotRepository,
	{
		// Ordered by slot name. A slot appears once a spool has been loaded into it.
		readonly findAll: () => Effect.Effect<ReadonlyArray<ListedPrinterSlot>, DbError>
		// Empties whichever slot holds the spool.
		readonly unload: (spoolId: SpoolId) => Effect.Effect<void, DbError>
		// Creates the slot or replaces what it holds.
		readonly put: (
			slot: SlotName,
			spoolId: Option.Option<SpoolId>,
		) => Effect.Effect<PrinterSlot, DbError>
	}
>()("PrinterSlotRepository") {}
