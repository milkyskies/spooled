import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { addCounts, mergeReasons, whereFromNote, withLevelReason } from "./shopping-merge"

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

describe("withLevelReason", () => {
	it("puts the level first and replaces an earlier level", () => {
		expect(withLevelReason(Option.none(), "Low")).toEqual(Option.some("Low"))
		expect(withLevelReason(Option.some("Low"), "Out")).toEqual(Option.some("Out"))
		expect(withLevelReason(Option.some("Low; for the lids"), "Out")).toEqual(
			Option.some("Out; for the lids"),
		)
	})
})

describe("whereFromNote", () => {
	it("takes the first line of the notes, or none when they are blank", () => {
		expect(whereFromNote(Option.some("100-yen shop\nthe blue one"))).toEqual(
			Option.some("100-yen shop"),
		)
		expect(whereFromNote(Option.some("  \n"))).toEqual(Option.none())
		expect(whereFromNote(Option.none())).toEqual(Option.none())
	})
})
