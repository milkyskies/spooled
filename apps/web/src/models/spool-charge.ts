import { Data } from "effect"
import type { PrintJobsListPrintJobSpoolCharges200Item } from "@/services/api/_generated/spooled"

// What one print really took from one spool.
export class SpoolCharge extends Data.Class<{
	readonly spoolId: string
	readonly takenGrams: number
	readonly ceilingGrams: number
}> {
	static fromApi(dto: PrintJobsListPrintJobSpoolCharges200Item): SpoolCharge {
		return new SpoolCharge({
			spoolId: dto.spoolId,
			takenGrams: dto.takenGrams,
			ceilingGrams: dto.ceilingGrams,
		})
	}
}
