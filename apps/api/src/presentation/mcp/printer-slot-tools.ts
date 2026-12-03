import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { listSlots } from "../../application/use-case/list-slots"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import { Failure } from "../../domain/models/failure"
import { ListedPrinterSlot, PrinterSlot } from "../../domain/models/printer-slot"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { TrayProfileRepository } from "../../domain/repositories/tray-profile-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const LoadSpoolTool = Tool.make("LoadSpool", {
	description:
		"Record which physical spool now sits in a printer slot (an AMS tray or an external holder), or empty the slot by passing a null spoolId. A spool sits in one slot, so loading it empties the slot it was in before. The printer listener uses the slots to charge each print to the right spool. It fills them from what the printer reports, so call this to answer a slot whose assignment is asked or to correct a wrong one. Loading a spool into a slot whose tray the printer has described also remembers that those tray values mean the spool's filament.",
	parameters: LoadSpoolInput,
	success: PrinterSlot,
	failure: Failure,
})

const ListSlotsTool = Tool.make("ListSlots", {
	description:
		"Read the printer slots: the spool in each with its filament key, what the printer reports about the tray (an empty reportedMaterial is a spool nobody has named on the printer, and null is an empty tray), and the assignment. An assignment of asked means the listener could not tell which spool is there: ask the user, offering the spools in candidateSpoolIds (look them up with the spool list), then answer with LoadSpool. A slot that was never loaded or reported is not listed.",
	success: Schema.Struct({ slots: Schema.Array(ListedPrinterSlot) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const PrinterSlotsToolkit = Toolkit.make(LoadSpoolTool, ListSlotsTool)

export const PrinterSlotsToolHandlersLive = PrinterSlotsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| FailureLog
			| IdGenerator
			| PrinterSlotRepository
			| SpoolRepository
			| Transactor
			| TrayProfileRepository
		>()

		return {
			LoadSpool: (input) => loadSpool(input).pipe(answerTool(services)),
			ListSlots: () =>
				listSlots().pipe(
					Effect.map((slots) => ({ slots })),
					answerTool(services),
				),
		}
	}),
)
