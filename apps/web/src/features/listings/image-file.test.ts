import { describe, expect, it } from "vitest"
import { moved } from "@/features/listings/image-file"

describe("moved", () => {
	it("moves an item one place and leaves the ends as they are", () => {
		expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"])
		expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"])
		expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"])
		expect(moved(["a", "b"], 1, 2)).toEqual(["a", "b"])
	})
})
