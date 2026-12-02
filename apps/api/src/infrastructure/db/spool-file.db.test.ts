import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import {
	ConfirmSpoolImportInput,
	confirmSpoolImport,
} from "../../application/use-case/confirm-spool-import"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { exportSpools } from "../../application/use-case/export-spools"
import { listSpools } from "../../application/use-case/list-spools"
import {
	PreviewSpoolImportInput,
	previewSpoolImport,
} from "../../application/use-case/preview-spool-import"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const preview = decoded(PreviewSpoolImportInput, previewSpoolImport)
const confirm = decoded(ConfirmSpoolImportInput, confirmSpoolImport)

const header = "filamentKey,shop,purchasedOn,priceYen,netGrams"

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"spools in and out as a file, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("exports, then imports into an empty shelf with the same ids and grams", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* addFilament({
						key: "jade",
						productLine: "jade",
						name: "翡翠 PLA",
						brand: "ELEGOO",
						material: "PLA",
					})
					const bought = yield* buySpool({
						filamentKey: "jade",
						shop: "Amazon",
						purchasedOn: "2026-10-01",
						priceYen: 1980,
						netGrams: 1000,
						notes: "=1+1, with a comma",
					})
					const csv = yield* exportSpools

					yield* emptyDatabase
					yield* addFilament({
						key: "jade",
						productLine: "jade",
						name: "翡翠 PLA",
						brand: "ELEGOO",
						material: "PLA",
					})

					const result = yield* confirm({ csv, skipLines: [] })
					const spools = yield* listSpools({})

					expect(result.added).toBe(1)
					expect(spools.map((spool) => [spool.id, spool.shop, spool.notes])).toEqual([
						[bought.id, "Amazon", Option.some("=1+1, with a comma")],
					])
				}),
			)

			it.effect(
				"adds only ready rows, leaves chosen lines out, and adds nothing the second time",
				() =>
					Effect.gen(function* () {
						yield* emptyDatabase
						yield* addFilament({
							key: "jade",
							productLine: "jade",
							name: "Jade",
							brand: "ELEGOO",
							material: "PLA",
						})
						const id = "01902d4e-7a1c-7c3f-bf2a-000000000001"
						const csv = [
							`id,${header}`,
							`${id},jade,Amazon,2026-11-01,2000,1000`,
							",jade,Amazon,2026-11-02,2000,1000",
							",teal,Amazon,2026-11-03,2000,1000",
							",jade,Amazon,2026-11-04,2000,1000",
						].join("\n")

						const shown = yield* preview({ csv })

						expect(shown.rows.map((row) => row.outcome)).toEqual([
							"ready",
							"ready",
							"error",
							"ready",
						])
						expect(yield* listSpools({})).toEqual([])

						const first = yield* confirm({ csv, skipLines: [5] })
						const again = yield* confirm({
							csv: `id,${header}\n${id},jade,Amazon,2026-11-01,2000,1000`,
							skipLines: [],
						})
						const spools = yield* listSpools({})

						expect(first.added).toBe(2)
						expect(again.added).toBe(0)
						expect(spools).toHaveLength(2)
						expect(spools.filter((spool) => spool.status === "sealed")).toHaveLength(2)
					}),
			)
		})
	},
)
