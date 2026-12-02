import { Option, Schema } from "effect"
import { describe, expect, it } from "vitest"
import { FilamentId } from "../models/filament"
import { SlotName } from "../models/printer-slot"
import { ListedSpool, SpoolId } from "../models/spool"
import { CalendarDate, FilamentKey, Grams, Name, PositiveGrams, Yen } from "../models/values"
import { exampleFilament } from "./example-filament"
import { searchWords, spoolMatches } from "./spool-search"

const spool = (fields: Partial<ListedSpool>) =>
	new ListedSpool({
		id: SpoolId.make("01902d4e-7a1c-7c3f-bf2a-00000000a001"),
		filamentId: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-00000000f001"),
		filamentKey: FilamentKey.make("elegoo-rapid-petg-white"),
		shop: Name.make("Amazon"),
		purchasedOn: CalendarDate.make("2026-01-01"),
		priceYen: Yen.make(2000),
		netGrams: PositiveGrams.make(1000),
		remainingGrams: Grams.make(800),
		status: "open",
		notes: Option.none(),
		createdAt: new Date(0),
		updatedAt: new Date(0),
		...fields,
	})
const filament = exampleFilament()

describe("spoolMatches", () => {
	it("needs every word", () => {
		const words = searchWords("elegoo petg")

		expect(spoolMatches(words, spool({}), filament, [])).toBe(true)
		expect(spoolMatches(searchWords("elegoo tpu"), spool({}), filament, [])).toBe(false)
	})

	it("treats full-width letters and case as equal", () => {
		expect(spoolMatches(searchWords("ＡＭＡＺＯＮ"), spool({}), filament, [])).toBe(true)
	})

	it("treats hiragana and katakana as equal", () => {
		expect(spoolMatches(searchWords("しろ"), spool({ shop: "シロ屋" }), undefined, [])).toBe(true)
	})

	it("finds the spool in a slot by 'slot 2'", () => {
		const slots = [Schema.decodeSync(SlotName)("ams1-2")]

		expect(spoolMatches(searchWords("slot 2"), spool({}), filament, slots)).toBe(true)
		expect(spoolMatches(searchWords("slot 3"), spool({}), filament, slots)).toBe(false)
	})

	it("matches everything for an empty query", () => {
		expect(spoolMatches(searchWords("   "), spool({}), filament, [])).toBe(true)
	})

	it("ignores words past the tenth", () => {
		expect(searchWords("a b c d e f g h i j k l")).toHaveLength(10)
	})
})
