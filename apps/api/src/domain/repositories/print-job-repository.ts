import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { PlateId } from "../models/plate-id"
import type {
	PrinterJobId,
	PrintJob,
	PrintJobFilament,
	PrintJobOutput,
	PrintJobRecord,
	PrintOutcome,
	PrintPurpose,
} from "../models/print-job"
import type { PrintJobId } from "../models/print-job-id"
import type { SlicedFileId } from "../models/sliced-file"
import type { SpoolCharge } from "../models/spool-charge"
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
	| "startedOutside"
	| "reviewNote"
	| "gramsEstimate"
	| "plateId"
	| "leftNozzleId"
	| "rightNozzleId"
	| "bedId"
> & {
	// The file the run saved while it printed. None links the job to its plate's file at its start.
	readonly slicedFileId: Option.Option<SlicedFileId>
}

export type NewPrintJobFilament = Pick<PrintJobFilament, "spoolId" | "grams">

// A spool of a new print, with what recording it takes from that spool.
export type ChargedPrintJobFilament = NewPrintJobFilament &
	Pick<SpoolCharge, "takenGrams" | "ceilingGrams">

export type NewPrintJobOutput = Pick<PrintJobOutput, "productId" | "quantity">

// An absent key keeps the stored value. A list of filaments or outputs replaces the stored one.
export type PrintJobPatch = Partial<
	Pick<
		PrintJob,
		| "startedAt"
		| "finishedAt"
		| "minutes"
		| "outcome"
		| "purpose"
		| "failureReason"
		| "notes"
		| "needsReview"
		| "gramsEstimate"
		| "plateId"
		| "leftNozzleId"
		| "rightNozzleId"
		| "bedId"
	>
> & {
	readonly filaments?: ReadonlyArray<NewPrintJobFilament>
	readonly outputs?: ReadonlyArray<NewPrintJobOutput>
}

export type PrintJobFilter = {
	readonly designId?: DesignId
	readonly outcome?: PrintOutcome
	readonly purpose?: PrintPurpose
	readonly startedFrom?: Date
	readonly startedBefore?: Date
	readonly needsReview?: boolean
	// Jobs that point at one of these plates and were recorded at or after the moment.
	readonly plateRuns?: { readonly plateIds: ReadonlyArray<PlateId>; readonly recordedFrom: Date }
}

export class PrintJobRepository extends Context.Service<
	PrintJobRepository,
	{
		// Newest start first.
		readonly findAll: (
			filter: PrintJobFilter,
		) => Effect.Effect<ReadonlyArray<PrintJobRecord>, DbError>
		readonly findById: (id: PrintJobId) => Effect.Effect<Option.Option<PrintJobRecord>, DbError>
		// Locks the job's row until the surrounding transaction ends, so two changes of one job cannot both act on the same stock.
		readonly findForUpdate: (
			id: PrintJobId,
		) => Effect.Effect<Option.Option<PrintJobRecord>, DbError>
		readonly findByPrinterJobId: (
			printerJobId: PrinterJobId,
		) => Effect.Effect<Option.Option<PrintJobRecord>, DbError>
		// False means the printer job id is already stored, and nothing was written.
		readonly insert: (
			job: NewPrintJob,
			filaments: ReadonlyArray<ChargedPrintJobFilament>,
			outputs: ReadonlyArray<NewPrintJobOutput>,
		) => Effect.Effect<boolean, DbError>
		// Moves updatedAt forward even when the patch is empty of columns, because a correction compares it to refuse a stale save.
		readonly update: (id: PrintJobId, patch: PrintJobPatch) => Effect.Effect<void, DbError>
		// Successful jobs recorded for each of the plates at or after a moment. A plate with none is absent. forStock counts the stock jobs, and false counts all the others.
		readonly countPlateRuns: (filter: {
			readonly plateIds: ReadonlyArray<PlateId>
			readonly recordedFrom: Date
			readonly forStock: boolean
		}) => Effect.Effect<ReadonlyMap<PlateId, number>, DbError>
	}
>()("PrintJobRepository") {}
