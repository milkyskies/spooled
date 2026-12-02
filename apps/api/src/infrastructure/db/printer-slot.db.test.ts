import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { SlotName } from "../../domain/models/printer-slot"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const load = decoded(LoadSpoolInput, loadSpool)

const slot = SlotName.make("ams1-2")
const since = new Date("2026-12-01T10:00:00Z")

describe.skipIf(Option.isNone(testDatabaseUrl))("a slot that looks empty, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("stores when the wait began and ends it when a spool is chosen or taken out", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addFilament({
					key: "petg-black",
					productLine: "petg-black",
					name: "PETG black",
					brand: "ELEGOO",
					material: "PETG",
				})

				const spool = yield* buySpool({
					filamentKey: "petg-black",
					shop: "Amazon",
					purchasedOn: "2026-11-01",
					priceYen: 1980,
					netGrams: 1000,
				})
				const slots = yield* PrinterSlotRepository
				const emptySince = () =>
					slots
						.findAll()
						.pipe(Effect.map((all) => all.find((one) => one.slot === slot)?.emptySince))

				yield* load({ slot, spoolId: spool.id })
				yield* slots.save({
					slot,
					spoolId: Option.some(spool.id),
					reportedMaterial: Option.some("PETG"),
					reportedColourHex: Option.none(),
					reportedPresetId: Option.none(),
					reportedAt: Option.some(since),
					emptySince: Option.some(since),
					assignment: "manual",
					candidateSpoolIds: [],
				})

				expect(yield* emptySince()).toEqual(Option.some(since))

				yield* load({ slot, spoolId: spool.id })

				expect(yield* emptySince()).toEqual(Option.none())

				yield* slots.save({
					slot,
					spoolId: Option.some(spool.id),
					reportedMaterial: Option.some("PETG"),
					reportedColourHex: Option.none(),
					reportedPresetId: Option.none(),
					reportedAt: Option.some(since),
					emptySince: Option.some(since),
					assignment: "manual",
					candidateSpoolIds: [],
				})
				yield* slots.unload(spool.id)

				expect(yield* emptySince()).toEqual(Option.none())
			}),
		)
	})
})
