import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { agentWriteTable } from "../../infrastructure/db/schema"
import {
	decoded,
	emptyDatabase,
	TestLive,
	testDatabaseUrl,
} from "../../infrastructure/db/test-database"
import { connect } from "./mcp-test-client"

const addDesign = decoded(CreateDesignInput, createDesign)
const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

// One 1000 g spool and a stock print of it that used 38 g, so the spool holds 962 g.
const recordedPrint = Effect.gen(function* () {
	yield* emptyDatabase
	yield* (yield* makeWithDefaults()).execute(sql`truncate agent_write`)
	yield* addDesign({ slug: "hooks", name: "Hooks" })
	yield* addFilament({
		key: "petg-white",
		productLine: "petg-white",
		name: "PETG white",
		brand: "ELEGOO",
		material: "PETG",
	})

	const spool = yield* buySpool({
		filamentKey: "petg-white",
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2000,
		netGrams: 1000,
	})
	const job = yield* recordJob({
		startedAt: "2026-12-01T10:00:00Z",
		finishedAt: "2026-12-01T12:00:00Z",
		minutes: 120,
		outcome: "success",
		purpose: "test",
		source: "printer",
		printerJobId: "printer-1",
		needsReview: true,
		reviewNote: "The spool is a guess.",
		filaments: [{ spoolId: spool.id, grams: 38 }],
	})

	return { job, spool }
})

const remaining = Effect.gen(function* () {
	const spools = yield* SpoolRepository

	return (yield* spools.findAll({})).map((spool) => spool.remainingGrams)
})

const writes = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	return yield* db.select().from(agentWriteTable).orderBy(agentWriteTable.at, agentWriteTable.id)
})

describe.skipIf(Option.isNone(testDatabaseUrl))("assistants change a print through /mcp", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("changes the grams, and the spool weight follows", () =>
			Effect.gen(function* () {
				const { job, spool } = yield* recordedPrint
				const call = yield* connect

				expect(yield* remaining).toEqual([962])

				const changed = yield* call("UpdatePrintJob", {
					id: job.id,
					seenUpdatedAt: job.updatedAt.toISOString(),
					filaments: [{ spoolId: spool.id, grams: 50 }],
					needsReview: false,
				})

				expect(changed.text).not.toContain('"isError":true')
				expect(yield* remaining).toEqual([950])
				expect((yield* writes).map((write) => [write.actor, write.tool, write.subjectRef])).toEqual(
					[["moss", "UpdatePrintJob", job.id]],
				)
			}),
		)

		it.effect("refuses a stale seenUpdatedAt and changes nothing", () =>
			Effect.gen(function* () {
				const { job, spool } = yield* recordedPrint
				const call = yield* connect

				const refused = yield* call("UpdatePrintJob", {
					id: job.id,
					seenUpdatedAt: new Date(job.updatedAt.getTime() - 60_000).toISOString(),
					filaments: [{ spoolId: spool.id, grams: 50 }],
				})

				expect(refused.text).toContain('"isError":true')
				expect(yield* remaining).toEqual([962])
				expect(yield* writes).toHaveLength(0)
			}),
		)

		it.effect("saves a purchase correction and keeps it in the agent-write log", () =>
			Effect.gen(function* () {
				const { spool } = yield* recordedPrint
				const call = yield* connect
				const replaces = {
					shop: "Amazon",
					purchasedOn: "2026-11-20",
					priceYen: 2000,
					netGrams: 1000,
				}

				const previewed = yield* call("PreviewSpoolPurchase", {
					id: spool.id,
					replaces,
					priceYen: 2400,
				})

				expect(previewed.text).not.toContain('"isError":true')
				expect((yield* (yield* SpoolRepository).findAll({}))[0]?.priceYen).toBe(2000)
				expect(yield* writes).toHaveLength(0)

				const saved = yield* call("CorrectSpoolPurchase", {
					id: spool.id,
					replaces,
					priceYen: 2400,
				})

				expect(saved.text).not.toContain('"isError":true')
				expect((yield* (yield* SpoolRepository).findAll({}))[0]?.priceYen).toBe(2400)
				expect((yield* writes).map((write) => [write.actor, write.tool, write.subjectRef])).toEqual(
					[["moss", "CorrectSpoolPurchase", spool.id]],
				)

				const stale = yield* call("CorrectSpoolPurchase", {
					id: spool.id,
					replaces,
					priceYen: 2600,
				})

				expect(stale.text).toContain('"isError":true')
				expect((yield* (yield* SpoolRepository).findAll({}))[0]?.priceYen).toBe(2400)
			}),
		)
	})
})
