import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option, Schema } from "effect"
import { PLATE_REQUIRED_MESSAGE } from "../../application/use-case/add-queue-entry"
import { FailureLogLive } from "../../application/use-case/failure-log"
import { Failure } from "../../domain/models/failure"
import { FailureLog } from "../../domain/services/failure-log"
import { queueEntryTable } from "../../infrastructure/db/schema"
import { emptyDatabase, TestLive, testDatabaseUrl } from "../../infrastructure/db/test-database"
import { connect } from "./mcp-test-client"

const ToolText = Schema.fromJsonString(
	Schema.Struct({
		result: Schema.Struct({
			isError: Schema.Boolean,
			content: Schema.Array(Schema.Struct({ text: Schema.String })),
		}),
	}),
)

const decodeFailure = Schema.decodeUnknownSync(Schema.fromJsonString(Failure))

const textOf = (body: string) => {
	const data = body.split("\n").find((line) => line.startsWith("data: "))
	const { result } = Schema.decodeUnknownSync(ToolText)(data?.slice("data: ".length) ?? body)

	return { isError: result.isError, text: result.content[0]?.text ?? "" }
}

describe.skipIf(Option.isNone(testDatabaseUrl))("failures through the real MCP endpoint", () => {
	layer(TestLive)((it) => {
		it.effect("answers a tool call for a missing design with the DesignNotFound Failure", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				const call = yield* connect

				const answer = textOf(
					(yield* call("UpdateDesign", { slug: "no-such-design", name: "Renamed" })).text,
				)

				expect(answer.isError).toBe(true)
				expect(decodeFailure(answer.text)).toStrictEqual({
					kind: "DesignNotFound",
					message: 'No design has the slug "no-such-design".',
					retry: "after-fix",
					fix: "Use a slug from the design list",
					detail: { slug: "no-such-design" },
				})
			}),
		)

		it.effect("refuses a queue entry without a plate and adds no row", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				const call = yield* connect

				const answer = textOf(
					(yield* call("AddQueueEntry", { purpose: "personal", label: "x" })).text,
				)
				const rows = yield* (yield* makeWithDefaults()).select().from(queueEntryTable)

				expect(answer.isError).toBe(true)
				expect(answer.text).toContain(PLATE_REQUIRED_MESSAGE)
				expect(rows).toHaveLength(0)
			}),
		)

		it.effect("keeps a recorded failure and lists it newest first", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* (yield* makeWithDefaults()).execute(sql`truncate failure`)

				const log = yield* FailureLog

				yield* log.record({
					source: "printer-listener",
					context: { doing: "record a print" },
					failure: { kind: "DbError", message: "The database did not answer", retry: "safe" },
				})
				yield* log.record({
					source: "http",
					context: { method: "GET", path: "/api/designs" },
					failure: {
						kind: "Bug",
						message: "spooled hit a bug and could not finish",
						retry: "after-fix",
						detail: { cause: "boom" },
					},
				})

				const call = yield* connect
				const answer = textOf((yield* call("ListFailures", {})).text)
				const listed = Schema.decodeUnknownSync(
					Schema.fromJsonString(
						Schema.Array(
							Schema.Struct({
								source: Schema.String,
								failure: Schema.Struct({ kind: Schema.String }),
							}),
						),
					),
				)(answer.text)

				expect(answer.isError).toBe(false)
				expect(listed.map(({ source, failure }) => [source, failure.kind])).toStrictEqual([
					["http", "Bug"],
					["printer-listener", "DbError"],
				])
			}).pipe(Effect.provide(FailureLogLive)),
		)
	})
})
