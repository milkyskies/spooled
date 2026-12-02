import { Context, type Effect } from "effect"
import type { PrinterSample } from "../models/printer-sample"
import type { DbError } from "./db-error"

export class PrinterSampleRepository extends Context.Service<
	PrinterSampleRepository,
	{
		// A minute that already has a sample keeps it.
		readonly insert: (sample: PrinterSample) => Effect.Effect<void, DbError>
		// Oldest first.
		readonly findSince: (since: Date) => Effect.Effect<ReadonlyArray<PrinterSample>, DbError>
		readonly deleteBefore: (before: Date) => Effect.Effect<void, DbError>
	}
>()("PrinterSampleRepository") {}
