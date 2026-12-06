import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PrintJobRecord } from "../models/print-job"
import { PrintJobId } from "../models/print-job-id"
import { defaultSettings } from "../models/settings"
import { SpoolId } from "../models/spool"
import { FilamentKey, PositiveGrams, Yen } from "../models/values"
import { withCosts } from "./job-cost"

const job = (minutes: Option.Option<number>) =>
	new PrintJobRecord({
		id: PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
		startedAt: new Date(0),
		finishedAt: Option.none(),
		minutes,
		plate: Option.none(),
		designId: Option.none(),
		designSlug: Option.none(),
		outcome: "success",
		purpose: "stock",
		failureReason: Option.none(),
		notes: Option.none(),
		source: "manual",
		printerJobId: Option.none(),
		needsReview: false,
		startedOutside: false,
		outsideStart: Option.none(),
		reviewNote: Option.none(),
		gramsEstimate: Option.none(),
		filaments: [
			{
				spoolId: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11"),
				filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
				grams: PositiveGrams.make(10.5),
				spoolPriceYen: Yen.make(2400),
				spoolNetGrams: PositiveGrams.make(1000),
			},
		],
		outputs: [],
		plateId: Option.none(),
		plateOutputs: [],
		leftNozzleId: Option.none(),
		rightNozzleId: Option.none(),
		bedId: Option.none(),
		leftNozzleKey: Option.none(),
		rightNozzleKey: Option.none(),
		bedKey: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

describe("withCosts", () => {
	// Filament costs 25.2 yen and 120 minutes of electricity costs 9.3 yen. Rounding each first gives 34.
	it("rounds filament plus electricity once", () => {
		const detail = withCosts(job(Option.some(120)), defaultSettings)

		expect(detail.filamentCostYen).toBe(25)
		expect(detail.electricityCostYen).toStrictEqual(Option.some(9))
		expect(detail.totalCostYen).toBe(35)
	})

	it("leaves electricity unknown without minutes and totals the filament alone", () => {
		const detail = withCosts(job(Option.none()), defaultSettings)

		expect(detail.electricityCostYen).toStrictEqual(Option.none())
		expect(detail.totalCostYen).toBe(25)
	})
})
