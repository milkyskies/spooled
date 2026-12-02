import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { Filament, FilamentId, Material, StudioFilamentId } from "../../domain/models/filament"
import { Spool } from "../../domain/models/spool"
import { FilamentKey, ProductLine } from "../../domain/models/values"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { type NewSpool, SpoolRepository } from "../../domain/repositories/spool-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { RecordSpoolPurchaseInput, recordSpoolPurchase } from "./record-spool-purchase"

const white = new Filament({
	id: FilamentId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
	studioId: StudioFilamentId.make("P0000000"),
	key: FilamentKey.make("elegoo-rapid-petg-white"),
	productLine: ProductLine.make("elegoo-rapid-petg-white"),
	name: "Rapid PETG White",
	brand: "ELEGOO",
	material: Material.make("PETG"),
	colourHex: Option.none(),
	diameterMm: 1.75,
	nozzleSettings: [],
	speckleColourHex: Option.none(),
	notes: Option.none(),
	bedSettings: [],
	limits: Option.none(),
	tests: [],
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const StubIdGenerator = Layer.succeed(IdGenerator, {
	nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b11"),
})

const StubFilamentRepository = Layer.succeed(FilamentRepository, {
	findAll: () => Effect.succeed([white]),
	findByKey: (key) => Effect.succeed(Option.liftPredicate(white, () => key === white.key)),
	findByStudioId: () => Effect.die("not used"),
	insert: () => Effect.die("not used"),
	update: () => Effect.die("not used"),
})

const makeTestLive = (inserted: Array<NewSpool>) =>
	Layer.mergeAll(
		StubIdGenerator,
		StubFilamentRepository,
		Layer.succeed(SpoolRepository, {
			findById: () => Effect.die("not used"),
			findAll: () => Effect.die("not used"),
			findForUpdate: () => Effect.die("not used"),
			insert: (spool, opening) =>
				Effect.sync(() => {
					inserted.push(spool)

					return new Spool({
						...spool,
						remainingGrams: opening.grams,
						createdAt: new Date(0),
						updatedAt: new Date(0),
					})
				}),
			update: () => Effect.die("not used"),
			changeGrams: () => Effect.die("not used"),
			findChanges: () => Effect.die("not used"),
		}),
	)

const purchase = (filamentKey: string) =>
	Schema.decodeUnknownEffect(RecordSpoolPurchaseInput)({
		filamentKey,
		shop: "Amazon",
		purchasedOn: "2026-11-20",
		priceYen: 2180,
		netGrams: 1000,
	})

describe("recordSpoolPurchase", () => {
	it.effect("starts a new spool sealed with all of its net grams remaining", () =>
		Effect.gen(function* () {
			const spool = yield* recordSpoolPurchase(yield* purchase("elegoo-rapid-petg-white"))

			expect(spool.filamentId).toBe(white.id)
			expect(spool.remainingGrams).toBe(1000)
			expect(spool.status).toBe("sealed")
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("names the unknown filament key and stores no spool", () => {
		const inserted: Array<NewSpool> = []

		return Effect.gen(function* () {
			const input = yield* purchase("elegoo-rapid-petg-pink")
			const error = yield* Effect.flip(recordSpoolPurchase(input))

			expect(error._tag).toBe("FilamentNotFound")
			expect(error).toHaveProperty("message", expect.stringContaining("elegoo-rapid-petg-pink"))
			expect(inserted).toHaveLength(0)
		}).pipe(Effect.provide(makeTestLive(inserted)))
	})
})
