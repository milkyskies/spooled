import { Data } from "effect"
import type {
	SpoolImportPreviewEncoded,
	SpoolImportRowEncoded,
	SpoolImportRowEncodedOutcome,
} from "@/services/api/_generated/spooled"

export type ImportOutcome = SpoolImportRowEncodedOutcome

export class SpoolImportRow extends Data.Class<{
	readonly line: number
	readonly outcome: ImportOutcome
	readonly reason: string | undefined
	readonly possibleDuplicate: boolean
	readonly filamentKey: string
	readonly shop: string
	readonly purchasedOn: string
	readonly priceYen: string
	readonly netGrams: string
}> {
	static fromApi(dto: SpoolImportRowEncoded): SpoolImportRow {
		return new SpoolImportRow({ ...dto, reason: dto.reason ?? undefined })
	}
}

export class SpoolImportPreview extends Data.Class<{
	readonly rows: ReadonlyArray<SpoolImportRow>
	readonly unknownColumns: ReadonlyArray<string>
}> {
	static fromApi(dto: SpoolImportPreviewEncoded): SpoolImportPreview {
		return new SpoolImportPreview({
			rows: dto.rows.map(SpoolImportRow.fromApi),
			unknownColumns: dto.unknownColumns,
		})
	}

	count(outcome: ImportOutcome): number {
		return this.rows.filter((row) => row.outcome === outcome).length
	}
}
