import { Context, type Effect } from "effect"
import type { PrintJobEdit } from "../models/print-job-edit"
import type { PrintJobId } from "../models/print-job-id"
import type { DbError } from "./db-error"

export class PrintJobEditRepository extends Context.Service<
	PrintJobEditRepository,
	{
		// Newest first.
		readonly findByPrintJob: (
			printJobId: PrintJobId,
		) => Effect.Effect<ReadonlyArray<PrintJobEdit>, DbError>
		readonly insert: (edit: PrintJobEdit) => Effect.Effect<void, DbError>
	}
>()("PrintJobEditRepository") {}
