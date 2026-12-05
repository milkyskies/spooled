import { describe, expect, it } from "vitest"
import { inStatusGroup, nextStatuses, shipByMark } from "@/features/orders/order-wording"

describe("shipByMark", () => {
	const today = "2026-12-05"

	it("counts the days a paid order is late", () => {
		expect(shipByMark({ status: "paid", shipBy: "2026-12-03" }, today)).toEqual({
			urgency: "late",
			text: "2 days late",
		})
	})

	it("marks today, the next three days and later apart", () => {
		expect(shipByMark({ status: "paid", shipBy: today }, today).urgency).toBe("today")
		expect(shipByMark({ status: "paid", shipBy: "2026-12-06" }, today)).toEqual({
			urgency: "soon",
			text: "Tomorrow",
		})
		expect(shipByMark({ status: "paid", shipBy: "2026-12-08" }, today).urgency).toBe("soon")
		expect(shipByMark({ status: "paid", shipBy: "2026-12-09" }, today)).toEqual({
			urgency: "later",
			text: "In 4 days",
		})
	})

	it("leaves a shipped order unmarked even past its date", () => {
		expect(shipByMark({ status: "shipped", shipBy: "2026-11-01" }, today).urgency).toBe("none")
	})

	it("says when a paid order has no date", () => {
		expect(shipByMark({ status: "paid", shipBy: undefined }, today)).toEqual({
			urgency: "none",
			text: "No date",
		})
	})
})

describe("nextStatuses", () => {
	it("never offers paid or shipped, which a shipment sets", () => {
		expect(nextStatuses("paid")).toEqual(["cancelled", "refunded"])
		expect(nextStatuses("shipped")).toEqual(["delivered", "refunded"])
		expect(nextStatuses("cancelled")).toEqual([])
	})
})

describe("inStatusGroup", () => {
	it("counts delivered as shipped and refunded as cancelled", () => {
		expect(inStatusGroup("delivered", "shipped")).toBe(true)
		expect(inStatusGroup("refunded", "cancelled")).toBe(true)
		expect(inStatusGroup("paid", "shipped")).toBe(false)
	})
})
