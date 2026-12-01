import { Context, type Effect } from "effect"
import type { PrintJobId } from "../models/print-job-id"
import type { SpoolId } from "../models/spool"
import type { SpoolCharge } from "../models/spool-charge"
import type { Grams } from "../models/values"
import type { DbError } from "./db-error"

export class SpoolChargeRepository extends Context.Service<
	SpoolChargeRepository,
	{
		// Includes spools since removed from the print. A job recorded before charges were kept has none.
		readonly findByPrintJob: (
			printJobId: PrintJobId,
		) => Effect.Effect<ReadonlyArray<SpoolCharge>, DbError>
		// Replaces the stored charge of each spool listed and leaves the others.
		readonly save: (
			printJobId: PrintJobId,
			charges: ReadonlyArray<SpoolCharge>,
		) => Effect.Effect<void, DbError>
		// Sets every stored charge on the spool to the grams its job now records for the spool, 0 when the job no longer uses it.
		readonly settle: (spoolId: SpoolId, ceilingGrams: Grams) => Effect.Effect<void, DbError>
	}
>()("SpoolChargeRepository") {}
