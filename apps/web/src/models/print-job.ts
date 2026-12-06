import { Data } from "effect"
import type { PrintJobDetail } from "@/services/api/_generated/spooled"

export type PrintOutcome = PrintJobDetail["outcome"]

export type JobPurpose = PrintJobDetail["purpose"]

export type PrintSource = PrintJobDetail["source"]

export type OutsideStart = NonNullable<PrintJobDetail["outsideStart"]>

// What the grams of a print were worked out from when nobody measured them.
export type GramsEstimate = "plate" | "progress" | "layers" | "layer-count"

export interface UsedSpool {
	readonly spoolId: string
	readonly filamentKey: string
	readonly grams: number
}

export interface FinishedItem {
	readonly productSku: string
	readonly quantity: number
}

export class PrintJob extends Data.Class<{
	readonly id: string
	// The API's own text, because a correction sends it back unchanged and a Date would round it.
	readonly updatedAt: string
	readonly startedAt: Date
	readonly finishedAt: Date | undefined
	readonly minutes: number | undefined
	readonly plate: string | undefined
	readonly plateId: string | undefined
	readonly designSlug: string | undefined
	readonly outcome: PrintOutcome
	readonly purpose: JobPurpose
	readonly failureReason: string | undefined
	readonly notes: string | undefined
	readonly source: PrintSource
	readonly gramsEstimate: GramsEstimate | undefined
	readonly needsDetails: boolean
	// Undefined for a print a start in spooled sent.
	readonly outsideStart: OutsideStart | undefined
	readonly reviewNote: string | undefined
	readonly leftNozzleKey: string | undefined
	readonly rightNozzleKey: string | undefined
	readonly bedKey: string | undefined
	readonly spools: ReadonlyArray<UsedSpool>
	readonly finishedItems: ReadonlyArray<FinishedItem>
	readonly filamentCostYen: number | undefined
	readonly electricityCostYen: number | undefined
	readonly totalCostYen: number | undefined
}> {
	static fromApi(dto: PrintJobDetail): PrintJob {
		// The API counts a print without recorded grams as 0 yen of filament, although its cost is not known.
		const gramsRecorded = dto.filaments.length > 0

		return new PrintJob({
			id: dto.id,
			updatedAt: dto.updatedAt,
			startedAt: new Date(dto.startedAt),
			finishedAt: dto.finishedAt === null ? undefined : new Date(dto.finishedAt),
			minutes: dto.minutes ?? undefined,
			plate: dto.plate ?? undefined,
			plateId: dto.plateId ?? undefined,
			designSlug: dto.designSlug ?? undefined,
			outcome: dto.outcome,
			purpose: dto.purpose,
			failureReason: dto.failureReason ?? undefined,
			notes: dto.notes ?? undefined,
			source: dto.source,
			gramsEstimate: dto.gramsEstimate ?? undefined,
			needsDetails: dto.needsReview,
			outsideStart: dto.outsideStart ?? undefined,
			reviewNote: dto.reviewNote ?? undefined,
			leftNozzleKey: dto.leftNozzleKey ?? undefined,
			rightNozzleKey: dto.rightNozzleKey ?? undefined,
			bedKey: dto.bedKey ?? undefined,
			spools: dto.filaments.map((filament) => ({
				spoolId: filament.spoolId,
				filamentKey: filament.filamentKey,
				grams: filament.grams,
			})),
			finishedItems: dto.outputs.map((output) => ({
				productSku: output.productSku,
				quantity: output.quantity,
			})),
			filamentCostYen: gramsRecorded ? dto.filamentCostYen : undefined,
			electricityCostYen: dto.electricityCostYen ?? undefined,
			totalCostYen: gramsRecorded ? dto.totalCostYen : undefined,
		})
	}

	get title(): string {
		return this.plate ?? "No plate recorded"
	}

	get grams(): number | undefined {
		if (this.spools.length === 0) return undefined

		return this.spools.reduce((total, spool) => total + spool.grams, 0)
	}
}
