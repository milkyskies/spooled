import { Context, type Effect, type Option } from "effect"
import type { PrintReport } from "../models/print-report"
import type { DbError } from "./db-error"

// Holds one report, the last one about a print on the printer.
export class PrintReportRepository extends Context.Service<
	PrintReportRepository,
	{
		readonly find: () => Effect.Effect<Option.Option<PrintReport>, DbError>
		// Replaces the stored report.
		readonly save: (report: PrintReport) => Effect.Effect<void, DbError>
		readonly clear: () => Effect.Effect<void, DbError>
	}
>()("PrintReportRepository") {}
