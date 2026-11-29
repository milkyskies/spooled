import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { listSlots } from "../../application/use-case/list-slots"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import { ListedPrinterSlot, PrinterSlot } from "../../domain/models/printer-slot"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { Transactor } from "../../domain/repositories/transactor"

const LoadSpoolTool = Tool.make("LoadSpool", {
	description:
		"Record which physical spool now sits in a printer slot (an AMS tray or the external holder), or empty the slot by passing a null spoolId. A spool sits in one slot, so loading it empties the slot it was in before. The printer listener uses the slots to charge each print to the right spool, so call it whenever a spool is swapped.",
	parameters: LoadSpoolInput,
	success: PrinterSlot,
	failure: SpoolNotFound,
})

const ListSlotsTool = Tool.make("ListSlots", {
	description:
		"Read the printer slots and the spool recorded in each, with the spool's filament key. A slot that was never loaded is not listed.",
	success: Schema.Struct({ slots: Schema.Array(ListedPrinterSlot) }),
}).annotate(Tool.Readonly, true)

export const PrinterSlotsToolkit = Toolkit.make(LoadSpoolTool, ListSlotsTool)

export const PrinterSlotsToolHandlersLive = PrinterSlotsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<PrinterSlotRepository | SpoolRepository | Transactor>()

		return {
			LoadSpool: (input) =>
				loadSpool(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListSlots: () =>
				listSlots().pipe(
					Effect.map((slots) => ({ slots })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
