import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { type FeeAppliesTo, PlatformFee, PlatformFeeId, PlatformId } from "../models/platform"
import { CalendarDate, Yen } from "../models/values"
import { japanDate } from "./japan-date"
import { feeRuleOn, feeYen } from "./platform-fee"

const rule = (startsOn: string, percentBasisPoints: number) =>
	new PlatformFee({
		id: PlatformFeeId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b20"),
		platformId: PlatformId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b21"),
		startsOn: CalendarDate.make(startsOn),
		percentBasisPoints,
		fixedYen: Yen.make(0),
		appliesTo: "items_and_shipping",
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

describe("feeRuleOn", () => {
	const rules = [rule("2026-04-01", 1100), rule("2026-01-01", 1000), rule("2026-07-01", 1200)]
	const chosenOn = (date: string) =>
		Option.getOrUndefined(feeRuleOn(rules, CalendarDate.make(date)))?.percentBasisPoints

	it("takes the latest rule that started on or before the date", () => {
		expect(chosenOn("2026-03-31")).toBe(1000)
		expect(chosenOn("2026-04-01")).toBe(1100)
		expect(chosenOn("2026-06-30")).toBe(1100)
		expect(chosenOn("2026-12-31")).toBe(1200)
	})

	it("finds no rule before the first one starts", () => {
		expect(chosenOn("2025-12-31")).toBeUndefined()
	})
})

describe("feeYen", () => {
	const charge = (
		percentBasisPoints: number,
		itemsTotalYen: number,
		shippingChargedYen = 0,
		appliesTo: FeeAppliesTo = "items_and_shipping",
		fixedYen = 0,
	) =>
		feeYen(
			{ percentBasisPoints, appliesTo, fixedYen: Yen.make(fixedYen) },
			{ itemsTotalYen: Yen.make(itemsTotalYen), shippingChargedYen: Yen.make(shippingChargedYen) },
		)

	it("rounds half a yen up", () => {
		expect(charge(1000, 1004)).toBe(100)
		expect(charge(1000, 1005)).toBe(101)
		// 20.5 yen exactly, which 250 * 0.082 computes as just under it.
		expect(charge(820, 250)).toBe(21)
	})

	it("charges shipping only when the rule covers it", () => {
		expect(charge(1066, 1500, 210)).toBe(182)
		expect(charge(1066, 1500, 210, "items")).toBe(160)
	})

	it("adds the fixed fee after rounding the percentage", () => {
		expect(charge(360, 1000, 0, "items", 40)).toBe(76)
	})
})

describe("japanDate", () => {
	it("moves to the next day at midnight in Japan", () => {
		expect(japanDate(new Date("2026-03-31T14:59:59Z"))).toBe("2026-03-31")
		expect(japanDate(new Date("2026-03-31T15:00:00Z"))).toBe("2026-04-01")
	})
})
