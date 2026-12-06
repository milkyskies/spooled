import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { isDriverProject, type OpenedProject, projectName } from "./opened-project"

const prints = "/home/onesc/.cache/spooled-studio-driver/prints"
const adapter: OpenedProject = {
	project: "adapter-200mm-flat",
	path: `${prints}/abc/adapter-200mm-flat.gcode.3mf`,
	openedAt: "2026-12-06T05:29:00.000Z",
}

describe("which open project the driver may discard", () => {
	it("names the project after the file, without .gcode.3mf", () => {
		expect(projectName(adapter.path)).toBe("adapter-200mm-flat")
	})

	it("owns a project whose title, without its *, is the recorded project", () => {
		expect(isDriverProject("* adapter-200mm-flat", Option.some(adapter), prints)).toBe(true)
		expect(isDriverProject("adapter-200mm-flat", Option.some(adapter), prints)).toBe(true)
	})

	it("does not own a project whose name only starts with the recorded one", () => {
		expect(isDriverProject("* adapter-200mm-flat-v2", Option.some(adapter), prints)).toBe(false)
	})

	it("does not own a project when nothing is recorded", () => {
		expect(isDriverProject("* adapter-200mm-flat", Option.none(), prints)).toBe(false)
	})

	it("does not own a project whose file is outside the prints folder", () => {
		const elsewhere = { ...adapter, path: "/home/onesc/work/adapter-200mm-flat.3mf" }

		expect(isDriverProject("* adapter-200mm-flat", Option.some(elsewhere), prints)).toBe(false)
		expect(
			isDriverProject(
				"* adapter-200mm-flat",
				Option.some({ ...adapter, path: `${prints}/../elsewhere/adapter-200mm-flat.3mf` }),
				prints,
			),
		).toBe(false)
	})
})
