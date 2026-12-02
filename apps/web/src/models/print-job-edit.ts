import { Data } from "effect"
import type { FinishedItem, GramsEstimate, JobPurpose, PrintOutcome } from "@/models/print-job"
import type {
	PrintJobEditEncoded,
	PrintJobEditEncodedChangesItem,
	PrintJobEditEncodedNoticesItem,
	PrintJobEditEncodedSpoolWeightsItem,
	PrintJobEditEncodedStockItem,
} from "@/services/api/_generated/spooled"

interface Changed<Value> {
	readonly from: Value
	readonly to: Value
}

export type PrintChange =
	| ({ readonly field: "outcome" } & Changed<PrintOutcome>)
	| ({ readonly field: "purpose" } & Changed<JobPurpose>)
	| ({ readonly field: "startedAt" } & Changed<Date>)
	| ({ readonly field: "finishedAt" } & Changed<Date | undefined>)
	| ({ readonly field: "minutes" } & Changed<number | undefined>)
	| ({ readonly field: "notes" | "failureReason" } & Changed<string | undefined>)
	| ({ readonly field: "leftNozzle" | "rightNozzle" | "bed" } & Changed<string | undefined>)
	| ({ readonly field: "needsReview" } & Changed<boolean>)
	| ({ readonly field: "gramsEstimate" } & Changed<GramsEstimate | undefined>)
	| ({ readonly field: "items" } & Changed<ReadonlyArray<FinishedItem>>)
	| ({ readonly field: "grams"; readonly spoolId: string } & Changed<number | undefined>)

export type PrintNotice = PrintJobEditEncodedNoticesItem

export type SpoolWeightChange = Readonly<PrintJobEditEncodedSpoolWeightsItem>

export type StockChange = Readonly<PrintJobEditEncodedStockItem>

const momentOf = (text: string | null) => (text === null ? undefined : new Date(text))

const changeFromApi = (dto: PrintJobEditEncodedChangesItem): PrintChange => {
	switch (dto.field) {
		case "outcome":
		case "purpose":
		case "needsReview":
		case "items":
			return dto
		case "startedAt":
			return { field: dto.field, from: new Date(dto.from), to: new Date(dto.to) }
		case "finishedAt":
			return { field: dto.field, from: momentOf(dto.from), to: momentOf(dto.to) }
		case "minutes":
			return { field: dto.field, from: dto.from ?? undefined, to: dto.to ?? undefined }
		case "gramsEstimate":
			return { field: dto.field, from: dto.from ?? undefined, to: dto.to ?? undefined }
		case "notes":
		case "failureReason":
		case "leftNozzle":
		case "rightNozzle":
		case "bed":
			return { field: dto.field, from: dto.from ?? undefined, to: dto.to ?? undefined }
		case "grams":
			return {
				field: dto.field,
				spoolId: dto.spoolId,
				from: dto.from ?? undefined,
				to: dto.to ?? undefined,
			}
		default: {
			const exhaustive: never = dto

			return exhaustive
		}
	}
}

export class PrintJobEdit extends Data.Class<{
	readonly id: string
	readonly actor: string
	readonly at: Date
	readonly changes: ReadonlyArray<PrintChange>
	readonly spoolWeights: ReadonlyArray<SpoolWeightChange>
	readonly stock: ReadonlyArray<StockChange>
	readonly notices: ReadonlyArray<PrintNotice>
}> {
	static fromApi(dto: PrintJobEditEncoded): PrintJobEdit {
		return new PrintJobEdit({
			id: dto.id,
			actor: dto.actor,
			at: new Date(dto.at),
			changes: dto.changes.map(changeFromApi),
			spoolWeights: dto.spoolWeights,
			stock: dto.stock,
			notices: dto.notices,
		})
	}
}
