import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { CreateFilamentInput, createFilament } from "../../application/use-case/create-filament"
import { LoadSpoolInput, loadSpool } from "../../application/use-case/load-spool"
import {
	RecordSpoolPurchaseInput,
	recordSpoolPurchase,
} from "../../application/use-case/record-spool-purchase"
import { stampDriedSpools } from "../../application/use-case/stamp-dried-spools"
import { AmsUnitName } from "../../domain/models/ams-unit"
import { SlotName } from "../../domain/models/printer-slot"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addFilament = decoded(CreateFilamentInput, createFilament)
const buySpool = decoded(RecordSpoolPurchaseInput, recordSpoolPurchase)
const load = decoded(LoadSpoolInput, loadSpool)

const purchase = {
	filamentKey: "nylon-black",
	shop: "Amazon",
	purchasedOn: "2026-11-01",
	priceYen: 3980,
	netGrams: 1000,
}

describe.skipIf(Option.isNone(testDatabaseUrl))(
	"the date a spool was dried, against Postgres",
	() => {
		layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
			it.effect("dates the spools in the slots of a unit and no others", () =>
				Effect.gen(function* () {
					yield* emptyDatabase
					yield* addFilament({
						key: "nylon-black",
						productLine: "nylon-black",
						name: "Nylon black",
						brand: "ELEGOO",
						material: "PA",
					})

					const inUnit = yield* buySpool(purchase)
					const inOtherUnit = yield* buySpool(purchase)
					const onShelf = yield* buySpool(purchase)

					yield* load({ slot: SlotName.make("ams1-2"), spoolId: inUnit.id })
					yield* load({ slot: SlotName.make("ams2-1"), spoolId: inOtherUnit.id })

					yield* stampDriedSpools([AmsUnitName.make("ams1")])

					const spools = yield* SpoolRepository
					const driedOn = (id: typeof inUnit.id) =>
						spools.findById(id).pipe(Effect.map(Option.flatMap((spool) => spool.lastDriedOn)))

					expect(Option.isSome(yield* driedOn(inUnit.id))).toBe(true)
					expect(yield* driedOn(inOtherUnit.id)).toEqual(Option.none())
					expect(yield* driedOn(onShelf.id)).toEqual(Option.none())
				}),
			)
		})
	},
)
