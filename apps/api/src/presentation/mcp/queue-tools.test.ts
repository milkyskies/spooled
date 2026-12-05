import { Tool } from "effect/ai"
import { OpenApi } from "effect/http-api"
import { describe, expect, it } from "vitest"
import { Api } from "../http/api"
import { QueueToolkit } from "./queue-tools"

const addQueueEntry = QueueToolkit.tools.AddQueueEntry

describe("the AddQueueEntry input", () => {
	it("requires a plateId and has no label in the MCP tool", () => {
		const schema = Tool.getJsonSchema(addQueueEntry)

		expect(schema.required).toContain("plateId")
		expect(Object.keys(schema.properties ?? {})).not.toContain("label")
	})

	it("gives the rule in the tool description", () => {
		expect(addQueueEntry.description).toContain("Every run needs a plate")
		expect(addQueueEntry.description).not.toContain("label")
		expect(addQueueEntry.description).not.toContain("no recorded plate")
	})

	it("requires a plateId and has no label in the OpenAPI document", () => {
		const spec = OpenApi.fromApi(Api)
		const body = JSON.stringify(spec.paths["/api/queue"]?.post?.requestBody)
		const ref = /#\/components\/schemas\/([^"]+)/.exec(body)?.[1]
		const schema =
			ref === undefined
				? JSON.parse(body).content["application/json"].schema
				: spec.components.schemas[ref]

		expect(schema.required).toContain("plateId")
		expect(Object.keys(schema.properties ?? {})).not.toContain("label")
	})
})
