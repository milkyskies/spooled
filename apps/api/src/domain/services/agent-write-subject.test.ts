import { Option } from "effect"
import { describe, expect, it } from "vitest"
import { subjectOfCall } from "./agent-write-subject"

describe("subjectOfCall", () => {
	it("names the record from a field that points at it", () => {
		expect(subjectOfCall("RecordOrder", { productSku: "HOOK-RED", orderId: "o-1" })).toEqual(
			Option.some({ kind: "order", ref: "o-1" }),
		)
	})

	it("reads a design's own slug and a product's own sku", () => {
		expect(subjectOfCall("CreateDesign", { slug: "shrimp-hotel", name: "Shrimp hotel" })).toEqual(
			Option.some({ kind: "design", ref: "shrimp-hotel" }),
		)
		expect(subjectOfCall("CreateProduct", { sku: "SHRIMP-HOTEL" })).toEqual(
			Option.some({ kind: "product", ref: "SHRIMP-HOTEL" }),
		)
	})

	it("takes the kind of a bare id from the tool name", () => {
		expect(subjectOfCall("UpdateListing", { id: "l-1", priceYen: 900 })).toEqual(
			Option.some({ kind: "listing", ref: "l-1" }),
		)
		expect(subjectOfCall("CorrectPrintJob", { id: "p-1" })).toEqual(
			Option.some({ kind: "printJob", ref: "p-1" }),
		)
	})

	it("names no record when the call sends none", () => {
		expect(subjectOfCall("CreateExpense", { amountYen: 300 })).toEqual(Option.none())
		expect(subjectOfCall("UpdateThing", { id: "x" })).toEqual(Option.none())
		expect(subjectOfCall("Anything", undefined)).toEqual(Option.none())
	})
})
