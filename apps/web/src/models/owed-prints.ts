import type { QueueListOwedPrints200 } from "@/services/api/_generated/spooled"

export interface OwedRun {
	readonly plateId: string
	readonly plateName: string
	readonly designSlug: string
	readonly orderId: string | undefined
	readonly dueOn: string | undefined
}

export interface OwedPrints {
	readonly runs: ReadonlyArray<OwedRun>
	readonly unplanned: ReadonlyArray<{ readonly productSku: string; readonly short: number }>
}

export const owedPrintsFromApi = (dto: QueueListOwedPrints200): OwedPrints => ({
	runs: dto.runs.map(
		(run): OwedRun => ({
			plateId: run.plateId,
			plateName: run.plateName,
			designSlug: run.designSlug,
			orderId: run.orderId ?? undefined,
			dueOn: run.dueOn ?? undefined,
		}),
	),
	unplanned: dto.unplanned,
})
