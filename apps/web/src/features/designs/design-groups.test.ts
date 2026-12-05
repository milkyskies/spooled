import { describe, expect, it } from "vitest"
import { arrangeDesigns } from "@/features/designs/design-groups"
import { Design, type DesignStatus } from "@/models/design"

const design = (name: string, status: DesignStatus, firstOpenTask?: string) =>
	new Design({
		id: "design-id",
		slug: name.toLowerCase(),
		name,
		status,
		openTaskCount: firstOpenTask === undefined ? 0 : 1,
		firstOpenTask,
		notes: undefined,
		pictureUpdatedAt: undefined,
	})

const names = (designs: ReadonlyArray<Design>) => designs.map((entry) => entry.name)

describe("arrangeDesigns", () => {
	it("puts work in progress first and keeps retired designs apart", () => {
		const arranged = arrangeDesigns([
			design("Old", "retired"),
			design("Sold", "selling"),
			design("Maybe", "idea"),
			design("Now", "drafting"),
			design("Made", "printed"),
			design("Drawn", "modelled"),
		])

		expect(names(arranged.current)).toEqual(["Now", "Drawn", "Made", "Maybe", "Sold"])
		expect(names(arranged.retired)).toEqual(["Old"])
	})

	it("puts designs with an open task first inside a status, then goes by name", () => {
		const arranged = arrangeDesigns([
			design("B", "printed"),
			design("C", "printed", "Print the coupon"),
			design("A", "printed"),
		])

		expect(names(arranged.current)).toEqual(["C", "A", "B"])
	})
})
