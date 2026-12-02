import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { getColourNames } from "../../application/use-case/get-colour-names"
import { getReorderForecast } from "../../application/use-case/get-reorder-forecast"
import { ListSpoolsInput, listSpools } from "../../application/use-case/list-spools"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import {
	UpdateReorderSettingsChanges,
	updateReorderSettings,
} from "../../application/use-case/update-reorder-settings"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)
const search = decoded(ListSpoolsInput, listSpools)
const changeReorder = decoded(UpdateReorderSettingsChanges, updateReorderSettings)

const bought = { shop: "Amazon", purchasedOn: "2026-06-01", priceYen: 1980, netGrams: 1000 }

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

describe.skipIf(Option.isNone(testDatabaseUrl))("spool upkeep, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("lists only the spools that match every word, whatever the case or width", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addFilament({
					key: "petg-white",
					productLine: "petg-white",
					name: "PETG white",
					brand: "ELEGOO",
					material: "PETG",
					colourHex: "#f5f5f5",
				})
				yield* addFilament({
					key: "pla-jade",
					productLine: "pla-jade",
					name: "PLA jade",
					brand: "Bambu",
					material: "PLA",
					colourHex: "#00a86b",
				})
				yield* buySpool({ filamentKey: "petg-white", ...bought })
				yield* buySpool({ filamentKey: "pla-jade", ...bought })

				const elegoo = yield* search({ search: "elegoo petg" })
				const wide = yield* search({ search: "ＥＬＥＧＯＯ" })
				const none = yield* search({ search: "elegoo jade" })
				const all = yield* search({})

				expect(elegoo.map(({ filamentKey }) => filamentKey)).toEqual(["petg-white"])
				expect(wide.map(({ filamentKey }) => filamentKey)).toEqual(["petg-white"])
				expect(none).toEqual([])
				expect(all).toHaveLength(2)
			}),
		)

		it.effect("names a filament by its colour and leaves out one without a colour", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addFilament({
					key: "pla-grey",
					productLine: "pla-grey",
					name: "Marble",
					brand: "Bambu",
					material: "PLA",
					colourHex: "#c8c8c8",
				})
				yield* addFilament({
					key: "pla-plain",
					productLine: "pla-plain",
					name: "Plain",
					brand: "Bambu",
					material: "PLA",
				})

				const names = yield* getColourNames

				expect(names.filaments.map(({ filamentKey }) => filamentKey)).toEqual(["pla-grey"])
				expect(names.filaments[0]?.name).toContain("grey")
			}),
		)

		it.effect("forecasts a reorder from use, moves it with the settings and stops watching", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* changeReorder({ deliveryDays: 5, marginDays: 14, startWatching: ["petg-white"] })
				yield* addFilament({
					key: "petg-white",
					productLine: "petg-white",
					name: "PETG white",
					brand: "ELEGOO",
					material: "PETG",
				})

				const spool = yield* buySpool({ filamentKey: "petg-white", ...bought })

				for (const days of [10, 1]) {
					yield* recordJob({
						startedAt: daysAgo(days),
						finishedAt: daysAgo(days - 0.1),
						plate: "pair",
						outcome: "success",
						purpose: "personal",
						source: "manual",
						filaments: [{ spoolId: spool.id, grams: 100 }],
					})
				}

				const roomy = yield* getReorderForecast
				yield* changeReorder({ marginDays: 365 })
				const tight = yield* getReorderForecast
				yield* changeReorder({ stopWatching: ["petg-white"] })
				const stopped = yield* getReorderForecast

				expect(roomy.rows.map(({ state }) => state)).toEqual(["ok"])
				expect(tight.rows.map(({ state }) => state)).toEqual(["low"])
				expect(stopped.rows).toEqual([])
				expect(stopped.unwatched.map(({ filamentKey }) => filamentKey)).toEqual(["petg-white"])

				yield* changeReorder({ marginDays: 14, startWatching: ["petg-white"] })
			}),
		)
	})
})
