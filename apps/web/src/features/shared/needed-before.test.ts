import { describe, expect, it } from "vitest"
import {
	neededBeforeText,
	plateChoices,
	samePlates,
	togglePlate,
} from "@/features/shared/needed-before"
import { Design, type DesignStatus } from "@/models/design"
import { Plate } from "@/models/plate"
import { Readiness } from "@/models/readiness"

const design = (slug: string, name: string, status: DesignStatus = "modelled") =>
	new Design({
		id: "design-id",
		slug,
		name,
		status,
		openTaskCount: 0,
		firstOpenTask: undefined,
		notes: undefined,
		pictureUpdatedAt: undefined,
	})

const plate = (id: string, designSlug: string) =>
	new Plate({
		id,
		designSlug,
		name: id,
		minutes: undefined,
		notes: undefined,
		nozzleDiameterMm: undefined,
		bedType: undefined,
		filaments: [],
		outputs: [],
		readiness: new Readiness({ ready: true, checks: [] }),
		lastPurpose: undefined,
	})

const designs = [
	design("shrimp-hotel", "Shrimp hotel"),
	design("stand", "Dryer stand"),
	design("old", "Coaster", "retired"),
	design("anchor", "Anchor"),
]

const plates = [
	plate("coupon", "stand"),
	plate("body", "shrimp-hotel"),
	plate("ring", "old"),
	plate("hook", "anchor"),
]

describe("neededBeforeText", () => {
	it("names the design only for a plate of another design", () => {
		const body = { id: "1", name: "body", designSlug: "shrimp-hotel" }

		expect(neededBeforeText(body, "shrimp-hotel", designs)).toBe("Needed before body")
		expect(neededBeforeText(body, "stand", designs)).toBe("Needed before body of Shrimp hotel")
		expect(neededBeforeText(body, undefined, [])).toBe("Needed before body of shrimp-hotel")
	})
})

describe("plateChoices", () => {
	it("puts the task's own design first and other designs after, by name", () => {
		const choices = plateChoices(plates, designs, "shrimp-hotel", new Set())

		expect(choices.own.map((entry) => entry.id)).toEqual(["body"])
		expect(choices.others.map((group) => group.designName)).toEqual(["Anchor", "Dryer stand"])
	})

	it("keeps a chosen plate of a retired design, so its link can be removed", () => {
		const choices = plateChoices(plates, designs, undefined, new Set(["ring"]))

		expect(choices.own).toEqual([])
		expect(choices.others.map((group) => group.designSlug)).toEqual([
			"anchor",
			"old",
			"stand",
			"shrimp-hotel",
		])
	})
})

describe("togglePlate and samePlates", () => {
	it("add and remove one plate, and compare without regard to order", () => {
		expect(togglePlate(["a"], "b")).toEqual(["a", "b"])
		expect(togglePlate(["a", "b"], "a")).toEqual(["b"])
		expect(samePlates(["a", "b"], ["b", "a"])).toBe(true)
		expect(samePlates(["a"], ["b"])).toBe(false)
	})
})
