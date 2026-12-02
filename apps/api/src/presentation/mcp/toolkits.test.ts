import { readFileSync } from "node:fs"
import { Context } from "effect"
import { Tool } from "effect/ai"
import { describe, expect, it } from "vitest"
import { readOnlyTools, toolkits } from "./toolkits"

const source = readFileSync(new URL("./toolkits.ts", import.meta.url), "utf8")

const namesIn = (text: string, pattern: RegExp) =>
	[...text.matchAll(pattern)].flatMap(([, name]) => (name === undefined ? [] : [name])).sort()

describe("the read-only tool list", () => {
	it("is built from every toolkit the server registers", () => {
		const registered = namesIn(source, /McpServer\.toolkit\((\w+)\)/g)
		const listed = namesIn(
			source.slice(source.indexOf("export const toolkits = ["), source.indexOf("]\n")),
			/^\t(\w+Toolkit),$/gm,
		)

		expect(registered.length).toBeGreaterThan(0)
		expect(listed).toEqual(registered)
	})

	it("holds every read tool of every toolkit", () => {
		const reads = toolkits.flatMap((toolkit) =>
			Object.values(toolkit.tools)
				.filter((tool) => Context.get(tool.annotations, Tool.Readonly))
				.map((tool) => tool.name),
		)

		expect(reads).toContain("GetUpkeep")
		expect(reads).toContain("ListPlateVersions")
		expect(reads.filter((name) => !readOnlyTools.has(name))).toEqual([])
	})
})
