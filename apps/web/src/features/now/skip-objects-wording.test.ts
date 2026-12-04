import { describe, expect, it } from "vitest"
import type { PlateObject } from "@/models/plate-objects"
import { confirmText, leavesNothing, objectLabels } from "./skip-objects-wording"

const object = (id: number, name: string, skipped = false): PlateObject => ({ id, name, skipped })

describe("skip objects wording", () => {
	it("numbers copies of one part and leaves a single part's name alone", () => {
		const labels = objectLabels([
			object(61, "hook.stl"),
			object(75, "hook.stl"),
			object(89, "clip.stl"),
		])

		expect([...labels.values()]).toEqual(["hook.stl 1 of 2", "hook.stl 2 of 2", "clip.stl"])
	})

	it("sees a choice of every object still printing as a stop", () => {
		const objects = [object(61, "hook.stl", true), object(75, "hook.stl"), object(89, "hook.stl")]

		expect(leavesNothing(objects, new Set([75, 89]))).toBe(true)
		expect(leavesNothing(objects, new Set([75]))).toBe(false)
	})

	it("asks once and says the skip cannot be undone", () => {
		expect(confirmText(["hook.stl 2 of 4"])).toBe(
			"Skip hook.stl 2 of 4? The printer will not print it. This cannot be undone.",
		)
		expect(confirmText(["hook.stl 1 of 4", "hook.stl 3 of 4"])).toBe(
			"Skip hook.stl 1 of 4, hook.stl 3 of 4? The printer will not print them. This cannot be undone.",
		)
	})
})
