import { describe, expect, test } from "vitest"
import type { OwedRun } from "@/models/owed-prints"
import {
	cancelledRunNote,
	countByPlate,
	owedHeadline,
	plateCountText,
	queuedText,
	queueQuestion,
	runsForOrder,
} from "./owed-prints"

const run = (plateId: string, orderId?: string): OwedRun => ({
	plateId,
	plateName: plateId,
	designSlug: "hooks",
	orderId,
	dueOn: undefined,
})

describe("owed prints", () => {
	test("counts the runs of each plate in the order they come", () => {
		const counts = countByPlate([run("body", "o1"), run("lid", "o1"), run("body")])

		expect(counts.map(plateCountText)).toEqual(["2 × body", "1 × lid"])
	})

	test("finds the runs of one order", () => {
		expect(runsForOrder([run("body", "o1"), run("lid", "o2")], "o2").map((r) => r.plateId)).toEqual(
			["lid"],
		)
	})

	test("never says nothing is owed while a product has no plate", () => {
		expect(owedHeadline([], [{ productSku: "HOTEL", short: 2 }])).toBe("Nothing to queue")
	})

	test("tells the owner a cancelled run is offered again", () => {
		expect(cancelledRunNote).toBe(
			"A run you cancelled is offered again while its order still needs the item. To stop it, cancel or ship the order, or lower the stock target.",
		)
	})

	test("words the headline, the question and the answer", () => {
		expect(owedHeadline([], [])).toBe("Nothing is owed")
		expect(owedHeadline([run("a")], [])).toBe("1 run owed")
		expect(queueQuestion([run("a"), run("b")])).toBe("Queue 2 runs?")
		expect(queuedText(0)).toBe("Nothing was added, the queue already covers it.")
		expect(queuedText(3)).toBe("3 runs added.")
	})
})
