import type { PrinterHistoryEncoded } from "@/services/api/_generated/spooled"

export interface HeaterSample {
	readonly at: Date
	readonly nozzle: number | undefined
	readonly nozzleTarget: number | undefined
	readonly bed: number | undefined
	readonly bedTarget: number | undefined
	readonly chamber: number | undefined
}

export interface PrinterHistory {
	readonly hours: number
	// A gap longer than this between two samples is a time with no report.
	readonly bucketMinutes: number
	readonly samples: ReadonlyArray<HeaterSample>
}

export const printerHistoryFromApi = (dto: PrinterHistoryEncoded): PrinterHistory => ({
	hours: dto.hours,
	bucketMinutes: dto.bucketMinutes,
	samples: dto.points.map((point) => ({
		at: new Date(point.at),
		nozzle: point.nozzle ?? undefined,
		nozzleTarget: point.nozzleTarget ?? undefined,
		bed: point.bed ?? undefined,
		bedTarget: point.bedTarget ?? undefined,
		chamber: point.chamber ?? undefined,
	})),
})
