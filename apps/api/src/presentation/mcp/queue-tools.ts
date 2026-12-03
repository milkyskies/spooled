import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { listOwedPrints, OwedPrints } from "../../application/use-case/list-owed-prints"
import { listQueue } from "../../application/use-case/list-queue"
import { PlanQueueResult, planQueue } from "../../application/use-case/plan-queue"
import {
	UpdateQueueEntryInput,
	updateQueueEntry,
} from "../../application/use-case/update-queue-entry"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateNotReady } from "../../domain/models/plate-not-ready"
import { CheckedQueueEntry, QueuedEntry } from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { PrintReportRepository } from "../../domain/repositories/print-report-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import type { TaskRepository } from "../../domain/repositories/task-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrinterMonitor } from "../../domain/services/printer-monitor"

const ListOwedPrintsTool = Tool.make("ListOwedPrints", {
	description:
		"Read the print runs that PlanQueue would add now, without adding them: for each run the plate, and the paid order it is for with the day that order must ship. Runs for orders come first, the soonest due first. unplanned lists short products that no plate makes. Use it to tell the owner what is still owed, for instance after a failed print.",
	success: OwedPrints,
}).annotate(Tool.Readonly, true)

const PlanQueueTool = Tool.make("PlanQueue", {
	description:
		"Add the print runs needed to cover every short product to the queue. A product is short by its stock target minus its stock, and stock is below zero for items owed to buyers. Runs already queued for stock are counted, so planning twice adds nothing. Runs for paid orders carry the order and its ship date. A retired product is never restocked: its target counts as 0, so only the items it owes buyers are queued. unplanned lists short products that no plate makes: record their plates with CreatePlate. Runs are added whether or not their plates are ready to print, so no order is left out of the queue. Check readiness on each added run and tell the owner what does not pass.",
	success: PlanQueueResult,
})

const AddQueueEntryTool = Tool.make("AddQueueEntry", {
	description:
		"Add one print run to the queue by hand, such as a personal print or a test coupon: a plate by its id from ListPlates, or a label for something that is no recorded plate. Use PlanQueue for runs that cover orders and stock targets. Each call adds one run, so call it once per run wanted. A plate that is not ready to print is refused with PlateNotReady, which lists the checks that do not pass: tell the owner what they are. Never pass printAnyway unless the owner said to print anyway. A run with the purpose test skips the tested check, because a test print is how a filament gets tested.",
	parameters: AddQueueEntryInput,
	success: CheckedQueueEntry,
	failure: Schema.Union([PlateNotFound, PlateNotReady, OrderNotFound, DueDateSetByOrder]),
})

const UpdateQueueEntryTool = Tool.make("UpdateQueueEntry", {
	description:
		"Record a change to one queue entry, found by its id from ListQueue: its priority, due date, status, notes, printAnyway, or the checklist of its run (plateWashed, rightPlateOn, levelingOn and firstLayerWatched). Only the fields you pass change. Never set printAnyway unless the owner said to print anyway: it lets a run be ready to start although its plate is not ready, such as a run PlanQueue added. Tick an item only when the owner says it was done. Setting a run back to queued unticks the whole checklist. RecordPrintJob with the plate name marks the first matching entry done by itself, so do not also set it done.",
	parameters: UpdateQueueEntryInput,
	success: CheckedQueueEntry,
	failure: Schema.Union([QueueEntryNotFound, DueDateSetByOrder]),
})

const ListQueueTool = Tool.make("ListQueue", {
	description:
		"Read the queued and printing runs in the order to print them: by due date with undated runs last, then priority, then age. The run on the printer keeps its real start as estimatedStartAt and ends at now plus the minutes the printer reports left. The other runs follow it without a break, from its end, or from now when nothing prints. A print started in Studio or on the printer holds the queue the same way, until the end the printer reports. fromLastReport is true when the print is paused or the printer is not reporting, so the times rest on its last report. late is true when estimatedFinishAt falls after the due day in Japan. minutesUnknown marks a run with no minutes, which adds nothing to the estimates. setupChanges lists the nozzles and the build plate to change before a queued run, because what is on the printer differs from what its plate was sliced for. filamentWarnings lists the filaments of a queued run that have no limits, or have no passed current test on what is fitted. readiness says whether the run's plate is ready to print now, with the reason for each check that does not pass, and is null for a run without a plate. readyToStart is true when plateWashed, rightPlateOn and levelingOn are ticked, and the plate is ready or printAnyway is set. A run without a plate needs only the three ticks. Nothing here stops a print started in Bambu Studio or on the printer, so tell the owner what does not pass.",
	success: Schema.Struct({ entries: Schema.Array(QueuedEntry) }),
}).annotate(Tool.Readonly, true)

export const QueueToolkit = Toolkit.make(
	ListOwedPrintsTool,
	PlanQueueTool,
	AddQueueEntryTool,
	UpdateQueueEntryTool,
	ListQueueTool,
)

export const QueueToolHandlersLive = QueueToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrinterSlotRepository
			| QueueRepository
			| NozzleRepository
			| BedRepository
			| FilamentRepository
			| FittedRepository
			| ProductRepository
			| StockRepository
			| PlateRepository
			| OrderRepository
			| PrintJobRepository
			| SpoolRepository
			| TaskRepository
			| Transactor
			| IdGenerator
			| PrinterMonitor
			| RunningPrintRepository
			| PrintReportRepository
		>()

		return {
			ListOwedPrints: () => listOwedPrints().pipe(Effect.provide(services), Effect.orDie),
			PlanQueue: () => planQueue().pipe(Effect.provide(services), Effect.orDie),
			AddQueueEntry: (input) =>
				addQueueEntry(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateQueueEntry: (input) =>
				updateQueueEntry(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListQueue: () =>
				listQueue().pipe(
					Effect.map((entries) => ({ entries })),
					Effect.provide(services),
					Effect.orDie,
				),
		}
	}),
)
