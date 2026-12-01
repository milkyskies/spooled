import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { GetPrintJobInput, getPrintJob } from "../../application/use-case/get-print-job"
import { ListPrintJobsInput, listPrintJobs } from "../../application/use-case/list-print-jobs"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { OutputsRequireSuccessfulJob } from "../../domain/models/outputs-require-successful-job"
import { PrintJobDetail } from "../../domain/models/print-job"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { OrderRepository } from "../../domain/repositories/order-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { StockRepository } from "../../domain/repositories/stock-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordPrintJobTool = Tool.make("RecordPrintJob", {
	description:
		"Record one run of the 3D printer: when it ran, whether it succeeded, why it was printed, the grams used from each spool (spool ids come from ListSpools) and, for a successful job, the finished items by product SKU. It takes the grams off each spool and marks a sealed spool open, so do not also call AdjustSpool for the same filament. The finished items of a stock job go into stock, so do not also call RecordStockMovement for them. A job with any other purpose keeps its items but adds none to stock. Pass the plate name when the run was a recorded plate: a successful job with no outputs then takes them from the plate, and the first queue entry for that plate is marked done. For a product made from several plates, the items appear on the run that completes the set. A job with no designSlug takes the design of the plate it matched. A name that plates of several designs share needs designSlug, or nothing is matched and a successful job is marked needsReview. Returns the job with its filament, electricity and total cost in yen.",
	parameters: RecordPrintJobInput,
	success: PrintJobDetail,
	failure: Schema.Union([
		DesignNotFound,
		ProductNotFound,
		SpoolNotFound,
		OutputsRequireSuccessfulJob,
		NozzleNotFound,
		NozzleDoesNotFit,
		BedNotFound,
	]),
})

const ListPrintJobsTool = Tool.make("ListPrintJobs", {
	description:
		"Read the recorded runs of the 3D printer, newest first, each with the filament it used, the items it produced and its filament, electricity and total cost in yen. A job with no minutes has a null electricity cost, and its total counts filament alone. Filter by design slug, outcome, purpose, needsReview, or start time: startedFrom is included and startedBefore is excluded. A job with needsReview true is one the printer listener could not fully attribute, and its reviewNote says what is missing. A job with gramsEstimate \"plate\" or \"progress\" holds estimated grams, so call them an estimate when you report them. \"plate\" means the printer's sliced file could not be read and the grams of the recorded plate were charged; the reviewNote says why. Estimated grams are already off the spools.",
	parameters: ListPrintJobsInput,
	success: Schema.Struct({ printJobs: Schema.Array(PrintJobDetail) }),
	failure: DesignNotFound,
}).annotate(Tool.Readonly, true)

const GetPrintJobTool = Tool.make("GetPrintJob", {
	description:
		"Read one recorded run of the 3D printer by its id: the filament it used from each spool, the items it produced and its filament, electricity and total cost in yen. A job with no minutes has a null electricity cost, and its total counts filament alone. A job with gramsEstimate \"plate\" or \"progress\" holds estimated grams, which are already off the spools, and its reviewNote says how they were estimated.",
	parameters: GetPrintJobInput,
	success: PrintJobDetail,
	failure: PrintJobNotFound,
}).annotate(Tool.Readonly, true)

const UpdatePrintJobTool = Tool.make("UpdatePrintJob", {
	description:
		"Change why one recorded print job was printed, or the nozzles and the build plate that were on the printer when it started, found by its id from ListPrintJobs. Only the fields you pass change. Set the purpose when the owner says a print was theirs (\"that one's mine\" is personal), was given away (gift), was a trial (test) or is for sale after all (stock). A job the printer reported is stock unless its queue entry said otherwise. Changing to stock adds the job's items to stock, and changing away from stock takes them out again, so do not also call RecordStockMovement. Spool grams never change. Setting the purpose a job already has changes nothing. For a product made from several plates, the items sit on the one run that completed the set, so change every run of that item.",
	parameters: UpdatePrintJobInput,
	success: PrintJobDetail,
	failure: Schema.Union([PrintJobNotFound, NozzleNotFound, NozzleDoesNotFit, BedNotFound]),
})

export const PrintJobsToolkit = Toolkit.make(
	RecordPrintJobTool,
	ListPrintJobsTool,
	GetPrintJobTool,
	UpdatePrintJobTool,
)

export const PrintJobsToolHandlersLive = PrintJobsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrintJobRepository
			| DesignRepository
			| ProductRepository
			| SpoolRepository
			| SettingRepository
			| StockRepository
			| PlateRepository
			| QueueRepository
			| OrderRepository
			| NozzleRepository
			| BedRepository
			| Transactor
			| IdGenerator
		>()

		return {
			RecordPrintJob: (input) =>
				recordPrintJob(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListPrintJobs: (input) =>
				listPrintJobs(input).pipe(
					Effect.map((printJobs) => ({ printJobs })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetPrintJob: (input) =>
				getPrintJob(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdatePrintJob: (input) =>
				updatePrintJob(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
