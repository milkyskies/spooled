import { PrintJob } from "@/models/print-job"
import type { PrintJobDetail } from "@/services/api/_generated/spooled"

// For tests.
export const examplePrintJob = (fields: Partial<PrintJobDetail> = {}) =>
	PrintJob.fromApi({
		id: "019ab000-0000-7000-8000-000000000001",
		startedAt: "2026-12-01T03:00:00.000Z",
		finishedAt: "2026-12-01T04:00:00.000Z",
		minutes: 60,
		plate: "hook-coupon",
		designId: null,
		outcome: "success",
		purpose: "test",
		failureReason: null,
		notes: null,
		source: "printer",
		printerJobId: null,
		needsReview: false,
		startedOutside: false,
		outsideStart: null,
		reviewNote: null,
		gramsEstimate: null,
		plateId: null,
		leftNozzleId: null,
		rightNozzleId: null,
		bedId: null,
		createdAt: "2026-12-01T04:00:00.000Z",
		updatedAt: "2026-12-01T04:00:00.000Z",
		designSlug: null,
		leftNozzleKey: null,
		rightNozzleKey: null,
		bedKey: null,
		filaments: [
			{
				spoolId: "019ab000-0000-7000-8000-00000000000a",
				filamentKey: "pla-black",
				grams: 12.5,
				spoolPriceYen: 2000,
				spoolNetGrams: 1000,
			},
		],
		outputs: [],
		plateOutputs: [],
		filamentCostYen: 25,
		electricityCostYen: 4,
		totalCostYen: 29,
		...fields,
	})
