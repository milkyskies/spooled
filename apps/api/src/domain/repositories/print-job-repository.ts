import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { PlateId } from "../models/plate-id"
import type {
	PrinterJobId,
	PrintJob,
	PrintJobFilament,
	PrintJobId,
	PrintJobOutput,
	PrintJobRecord,
	PrintOutcome,
	PrintPurpose,
} from "../models/print-job"
import type { DbError } from "./db-error"

export type NewPrintJob = Pick<
	PrintJob,
	| "id"
	| "startedAt"
	| "finishedAt"
	| "minutes"
	| "plate"
	| "designId"
	| "outcome"
	| "purpose"
	| "failureReason"
	| "notes"
	| "source"
	| "printerJobId"
	| "needsReview"
	| "reviewNote"
	| "plateId"
>

export type NewPrintJobFilament = Pick<PrintJobFilament, "spoolId" | "grams">

export type NewPrintJobOutput = Pick<PrintJobOutput, "productId" | "quantity">

export type PrintJobFilter = {
	readonly designId?: DesignId
	readonly outcome?: PrintOutcome
	readonly purpose?: PrintPurpose
	readonly startedFrom?: Date
	readonly startedBefore?: Date
	readonly needsReview?: boolean
}

export class PrintJobRepository extends Context.Service<
	PrintJobRepository,
	{
		// Newest start first.
		readonly findAll: (
			filter: PrintJobFilter,
		) => Effect.Effect<ReadonlyArray<PrintJobRecord>, DbError>
		readonly findById: (id: PrintJobId) => Effect.Effect<Option.Option<PrintJobRecord>, DbError>
		readonly findByPrinterJobId: (
			printerJobId: PrinterJobId,
		) => Effect.Effect<Option.Option<PrintJobRecord>, DbError>
		// False means the printer job id is already stored, and nothing was written.
		readonly insert: (
			job: NewPrintJob,
			filaments: ReadonlyArray<NewPrintJobFilament>,
			outputs: ReadonlyArray<NewPrintJobOutput>,
		) => Effect.Effect<boolean, DbError>
		// Successful jobs recorded for each of the plates at or after a moment. A plate with none is absent.
		readonly countPlateRuns: (filter: {
			readonly plateIds: ReadonlyArray<PlateId>
			readonly recordedFrom: Date
		}) => Effect.Effect<ReadonlyMap<PlateId, number>, DbError>
	}
>()("PrintJobRepository") {}
