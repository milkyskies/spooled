import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { agentWriteTable } from "../../infrastructure/db/schema"
import { emptyDatabase, TestLive, testDatabaseUrl } from "../../infrastructure/db/test-database"
import { connect } from "./mcp-test-client"

const kept = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	return yield* db.select().from(agentWriteTable).orderBy(agentWriteTable.at, agentWriteTable.id)
})

describe.skipIf(Option.isNone(testDatabaseUrl))("agent writes through the MCP endpoint", () => {
	layer(TestLive)((it) => {
		it.effect(
			"keeps the key name and time of a write, and nothing for a refused write or a read",
			() =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* (yield* makeWithDefaults()).execute(sql`truncate agent_write`)
					const call = yield* connect

					const before = Date.now()
					const created = yield* call("CreateDesign", {
						slug: "shrimp-hotel",
						name: "Shrimp hotel",
					})

					expect(created.text).toContain("shrimp-hotel")
					expect(created.text).not.toContain('"isError":true')

					const afterWrite = yield* kept

					expect(afterWrite).toHaveLength(1)
					expect(afterWrite[0]).toMatchObject({
						actor: "moss",
						tool: "CreateDesign",
						subjectKind: "design",
						subjectRef: "shrimp-hotel",
					})
					expect(afterWrite[0]?.at.getTime() ?? 0).toBeGreaterThanOrEqual(before - 1000)
					expect(afterWrite[0]?.at.getTime() ?? 0).toBeLessThanOrEqual(Date.now() + 1000)

					const refused = yield* call("UpdateDesign", { slug: "no-such-design", name: "x" })

					expect(refused.text).toContain("isError")
					expect(yield* kept).toHaveLength(1)

					const read = yield* call("ListDesignSizes", { slug: "shrimp-hotel" })

					expect(read.text).toContain("sizes")
					expect(yield* kept).toHaveLength(1)
				}),
		)
	})
})
