import { readFileSync } from "node:fs"
import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Effect, Option } from "effect"
import { AdjustSpoolInput, adjustSpool } from "../../application/use-case/adjust-spool"
import {
	ConfirmSpoolImportInput,
	confirmSpoolImport,
} from "../../application/use-case/confirm-spool-import"
import {
	CorrectSpoolPurchaseInput,
	correctSpoolPurchase,
} from "../../application/use-case/correct-spool-purchase"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { listSpoolChanges } from "../../application/use-case/list-spool-changes"
import { listSpools } from "../../application/use-case/list-spools"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { UpdatePrintJobInput, updatePrintJob } from "../../application/use-case/update-print-job"
import type { SpoolId } from "../../domain/models/spool"
import { toHundredths } from "../../domain/services/grams"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const correctJob = decoded(UpdatePrintJobInput, updatePrintJob)
const adjust = decoded(AdjustSpoolInput, adjustSpool)
const correctPurchase = decoded(CorrectSpoolPurchaseInput, correctSpoolPurchase)
const importSpools = decoded(ConfirmSpoolImportInput, confirmSpoolImport)

const bought = { shop: "Amazon", purchasedOn: "2026-11-20", priceYen: 2000, netGrams: 1000 }

// The rows of the spool and its stored grams, which the list must always add up to.
const ledger = (id: SpoolId) =>
	Effect.gen(function* () {
		const changes = yield* listSpoolChanges({ id })
		const spool = (yield* listSpools({})).find((one) => one.id === id)
		const sum = changes.reduce((total, change) => total + toHundredths(change.grams), 0) / 100

		return { changes, sum, stored: spool?.remainingGrams }
	})

const expectRows = (id: SpoolId, count: number) =>
	Effect.gen(function* () {
		const { changes, sum, stored } = yield* ledger(id)

		expect(changes).toHaveLength(count)
		expect(sum).toBe(stored)
		expect(changes[0]?.leftGrams).toBe(stored)

		return changes
	})

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"a spool's list of changes, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect(
				"writes one row for each path that changes grams, and the rows sum to the grams",
				() =>
					Effect.gen(function* () {
						yield* emptyDatabase
						yield* addFilament({
							key: "petg-white",
							productLine: "petg-white",
							name: "PETG white",
							brand: "ELEGOO",
							material: "PETG",
						})

						const spool = yield* buySpool({ filamentKey: "petg-white", ...bought })
						const [purchase] = yield* expectRows(spool.id, 1)

						expect(purchase).toMatchObject({ kind: "bought", grams: 1000, leftGrams: 1000 })

						const report = {
							startedAt: "2026-12-01T10:00:00Z",
							finishedAt: "2026-12-01T12:00:00Z",
							outcome: "success" as const,
							purpose: "test" as const,
							source: "printer" as const,
							printerJobId: "printer-1",
							filaments: [{ spoolId: spool.id, grams: 12.34 }],
						}
						const job = yield* recordJob(report)
						const [printed] = yield* expectRows(spool.id, 2)

						expect(printed).toMatchObject({
							kind: "printed",
							grams: -12.34,
							leftGrams: 987.66,
							printJobId: Option.some(job.id),
							at: new Date("2026-12-01T12:00:00Z"),
						})

						yield* recordJob(report)
						yield* expectRows(spool.id, 2)

						const corrected = yield* correctJob({
							id: job.id,
							seenUpdatedAt: job.updatedAt.toISOString(),
							filaments: [{ spoolId: spool.id, grams: 20 }],
						})
						const [printCorrected] = yield* expectRows(spool.id, 3)

						expect(printCorrected).toMatchObject({
							kind: "printCorrected",
							grams: -7.66,
							leftGrams: 980,
							printJobId: Option.some(job.id),
						})

						yield* correctJob({
							id: job.id,
							seenUpdatedAt: corrected.updatedAt.toISOString(),
							filaments: [{ spoolId: spool.id, grams: 25 }],
							changeSpoolWeights: false,
						})
						yield* expectRows(spool.id, 3)

						yield* adjust({
							id: spool.id,
							remainingGrams: 950,
							weighed: true,
							reason: "On the scale",
						})
						const [weighed] = yield* expectRows(spool.id, 4)

						expect(weighed).toMatchObject({
							kind: "weighed",
							grams: -30,
							leftGrams: 950,
							reason: Option.some("On the scale"),
							printJobId: Option.none(),
						})

						yield* adjust({ id: spool.id, notes: "Kept in the dry box" })
						yield* expectRows(spool.id, 4)

						yield* adjust({ id: spool.id, remainingGrams: 900 })
						const [adjusted] = yield* expectRows(spool.id, 5)

						expect(adjusted).toMatchObject({ kind: "adjusted", grams: -50, leftGrams: 900 })

						yield* correctPurchase({ id: spool.id, replaces: bought, priceYen: 2500 })
						yield* expectRows(spool.id, 5)

						yield* recordJob({
							...report,
							printerJobId: "printer-2",
							filaments: [{ spoolId: spool.id, grams: 1200 }],
						})
						const [emptied] = yield* expectRows(spool.id, 6)

						expect(emptied).toMatchObject({ kind: "printed", grams: -900, leftGrams: 0 })
					}),
			)

			it.effect("starts an imported spool with one row of the grams the file gives", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* addFilament({
						key: "jade",
						productLine: "jade",
						name: "Jade",
						brand: "ELEGOO",
						material: "PLA",
					})

					const csv = [
						"filamentKey,shop,purchasedOn,priceYen,netGrams,remainingGrams",
						"jade,Amazon,2026-11-01,2000,1000,640.5",
					].join("\n")

					yield* importSpools({ csv, skipLines: [] })

					const [spool] = yield* listSpools({})

					if (spool === undefined) return expect.unreachable("the import added no spool")

					const [imported] = yield* expectRows(spool.id, 1)

					expect(imported).toMatchObject({ kind: "imported", grams: 640.5, leftGrams: 640.5 })
				}),
			)

			it.effect("gives every spool from before the list one opening row of its grams", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* addFilament({
						key: "petg-white",
						productLine: "petg-white",
						name: "PETG white",
						brand: "ELEGOO",
						material: "PETG",
					})

					const db = yield* makeWithDefaults()
					const full = yield* buySpool({ filamentKey: "petg-white", ...bought })
					const used = yield* buySpool({ filamentKey: "petg-white", ...bought })
					const migration = readFileSync(
						new URL(
							"../../../drizzle/migrations/20261202034524_spool_changes/migration.sql",
							import.meta.url,
						),
						"utf8",
					)
					const opening = migration
						.split("--> statement-breakpoint")
						.map((statement) => statement.trim())
						.find((statement) => statement.startsWith("INSERT INTO"))

					if (opening === undefined) return expect.unreachable("the migration adds no opening rows")

					// The spools are put back as they stood before the list: grams on the spool, no rows.
					yield* db.execute(sql`update spool set remaining_grams = 412.37 where id = ${used.id}`)
					yield* db.execute(sql`delete from spool_change`)
					yield* db.execute(sql.raw(opening))

					const [fullOpening] = yield* expectRows(full.id, 1)
					const [usedOpening] = yield* expectRows(used.id, 1)

					expect(fullOpening).toMatchObject({ kind: "opening", grams: 1000, leftGrams: 1000 })
					expect(usedOpening).toMatchObject({ kind: "opening", grams: 412.37, leftGrams: 412.37 })
				}),
			)
		})
	},
)
