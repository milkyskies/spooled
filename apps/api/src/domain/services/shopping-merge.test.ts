import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { addCounts, mergeReasons } from "./shopping-merge"

describe("mergeReasons", () => {
	it("joins a new reason to the one already given", () => {
		expect(mergeReasons(Option.some("for the lids"), Option.some("spare for moss"))).toEqual(
			Option.some("for the lids; spare for moss"),
		)
	})

	it("keeps one line when the same reason comes twice, whatever the capitals", () => {
		expect(mergeReasons(Option.some("For the lids"), Option.some("for the lids "))).toEqual(
			Option.some("For the lids"),
		)
	})

	it("takes the new reason when none was given", () => {
		expect(mergeReasons(Option.none(), Option.some("for the lids"))).toEqual(
			Option.some("for the lids"),
		)
		expect(mergeReasons(Option.some("for the lids"), Option.none())).toEqual(
			Option.some("for the lids"),
		)
	})
})

describe("addCounts", () => {
	it("adds and stops at the largest count", () => {
		expect(addCounts(2, 3)).toBe(5)
		expect(addCounts(9998, 5)).toBe(9999)
	})
})
