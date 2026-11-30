import { Data } from "effect"
import type { PrintJobDetail } from "@/services/api/_generated/spooled"

export type PrintOutcome = PrintJobDetail["outcome"]

export type JobPurpose = PrintJobDetail["purpose"]

export class PrintJob extends Data.Class<{
	readonly id: string
	readonly startedAt: Date
	readonly minutes: number | undefined
	readonly plate: string | undefined
	readonly outcome: PrintOutcome
	readonly purpose: JobPurpose
	readonly leftNozzleKey: string | undefined
	readonly rightNozzleKey: string | undefined
	readonly bedKey: string | undefined
}> {
	static fromApi(dto: PrintJobDetail): PrintJob {
		return new PrintJob({
			id: dto.id,
			startedAt: new Date(dto.startedAt),
			minutes: dto.minutes ?? undefined,
			plate: dto.plate ?? undefined,
			outcome: dto.outcome,
			purpose: dto.purpose,
			leftNozzleKey: dto.leftNozzleKey ?? undefined,
			rightNozzleKey: dto.rightNozzleKey ?? undefined,
			bedKey: dto.bedKey ?? undefined,
		})
	}
}
