import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Result, Schema } from "effect"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateStudioId } from "../../domain/models/duplicate-studio-id"
import { Filament } from "../../domain/models/filament"
import { FilamentKey } from "../../domain/models/values"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { IdGenerator } from "../../domain/services/id-generator"
import { studioIdOf } from "../../domain/services/studio-filament"
import { CreateFilamentInput, createFilament } from "./create-filament"

const StubIdGenerator = Layer.succeed(IdGenerator, {
	nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10"),
})

const InMemoryFilamentRepository = Layer.sync(FilamentRepository, () => {
	const stored = new Map<string, Filament>()

	return {
		findAll: () => Effect.sync(() => [...stored.values()]),
		findByKey: (key) => Effect.sync(() => Option.fromNullishOr(stored.get(key))),
		findByStudioId: (studioId) =>
			Effect.sync(() =>
				Option.fromNullishOr(
					[...stored.values()].find((filament) => filament.studioId === studioId),
				),
			),
		insert: (filament) =>
			Effect.sync(() => {
				if (stored.has(filament.key)) return Option.none()

				const inserted = new Filament({
					...filament,
					tests: [],
					createdAt: new Date(0),
					updatedAt: new Date(0),
				})
				stored.set(filament.key, inserted)

				return Option.some(inserted)
			}),
		update: () => Effect.die("not used"),
	}
})

const TestLive = Layer.mergeAll(
	StubIdGenerator,
	InMemoryFilamentRepository,
	Layer.succeed(Transactor, { run: (effect) => effect }),
)

const nozzleSetting = (fields: Record<string, unknown>) => ({
	nozzleSettings: [
		{ diameterMm: 0.4, slicerPreset: "Generic PLA", nozzleTemperatureC: null, ...fields },
	],
})

const bedSetting = (fields: Record<string, unknown>) => ({
	bedSettings: [{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: null, ...fields }],
})

const decode = (fields: Record<string, unknown>) =>
	Schema.decodeUnknownEffect(CreateFilamentInput)({
		key: "polymaker-asa-white",
		productLine: "polymaker-polylite-asa",
		name: "PolyLite ASA White",
		brand: "Polymaker",
		material: "ASA",
		...fields,
	})

describe("createFilament", () => {
	it.effect("keeps the product line and refuses a filament without one", () =>
		Effect.gen(function* () {
			const filament = yield* createFilament(yield* decode({}))
			const missing = yield* Effect.result(decode({ productLine: undefined }))
			const notKebab = yield* Effect.result(decode({ productLine: "Polymaker ASA" }))

			expect(filament.productLine).toBe("polymaker-polylite-asa")
			expect(Result.isFailure(missing)).toBe(true)
			expect(Result.isFailure(notKebab)).toBe(true)
		}).pipe(Effect.provide(TestLive)),
	)

	it.effect("gives the filament a Studio identifier made from its id", () =>
		Effect.gen(function* () {
			const filament = yield* createFilament(yield* decode({}))

			expect(filament.studioId).toBe(studioIdOf(filament.id))
		}).pipe(Effect.provide(TestLive)),
	)

	it.effect("saves nothing when another filament already has the identifier", () =>
		Effect.gen(function* () {
			const first = yield* createFilament(yield* decode({}))
			const result = yield* Effect.result(
				createFilament(yield* decode({ key: "polymaker-asa-black" })),
			)

			expect(result).toEqual(
				Result.fail(
					new DuplicateStudioId({
						key: FilamentKey.make("polymaker-asa-black"),
						studioId: first.studioId,
						takenBy: first.key,
					}),
				),
			)
		}).pipe(Effect.provide(TestLive)),
	)

	it.effect("stores a material trimmed and in capitals", () =>
		Effect.gen(function* () {
			const filament = yield* createFilament(yield* decode({ material: " pa-cf " }))

			expect(filament.material).toBe("PA-CF")
		}).pipe(Effect.provide(TestLive)),
	)

	it.effect("rejects a material that is not one word of a plastic's name", () =>
		Effect.gen(function* () {
			for (const material of ["", "  ", "PA CF", "3D-PLA", "PLA_CF", "_SUPPORT"]) {
				const result = yield* Effect.result(decode({ material }))

				expect(Result.isFailure(result), material).toBe(true)
			}
		}),
	)

	it.effect("rejects a blank preset or note and a speckle colour that is not #rrggbb", () =>
		Effect.gen(function* () {
			for (const fields of [
				nozzleSetting({ slicerPreset: " " }),
				{ notes: " \n " },
				{ speckleColourHex: "grey" },
			]) {
				const result = yield* Effect.result(decode(fields))

				expect(Result.isFailure(result), JSON.stringify(fields)).toBe(true)
			}
		}),
	)

	it.effect("accepts whole temperatures up to the edges of each range", () =>
		Effect.gen(function* () {
			for (const fields of [
				{ ...nozzleSetting({ nozzleTemperatureC: 150 }), ...bedSetting({ bedTemperatureC: 20 }) },
				{ ...nozzleSetting({ nozzleTemperatureC: 350 }), ...bedSetting({ bedTemperatureC: 120 }) },
			]) {
				const result = yield* Effect.result(decode(fields))

				expect(Result.isSuccess(result), JSON.stringify(fields)).toBe(true)
			}
		}),
	)

	it.effect("rejects a temperature outside its range or with a fraction", () =>
		Effect.gen(function* () {
			for (const fields of [
				nozzleSetting({ nozzleTemperatureC: 149 }),
				nozzleSetting({ nozzleTemperatureC: 351 }),
				nozzleSetting({ nozzleTemperatureC: 230.5 }),
				bedSetting({ bedTemperatureC: 19 }),
				bedSetting({ bedTemperatureC: 121 }),
				bedSetting({ bedTemperatureC: 60.5 }),
			]) {
				const result = yield* Effect.result(decode(fields))

				expect(Result.isFailure(result), JSON.stringify(fields)).toBe(true)
			}
		}),
	)

	it.effect("rejects a size nobody makes, an unknown build plate type and one listed twice", () =>
		Effect.gen(function* () {
			const [nozzleEntry] = nozzleSetting({}).nozzleSettings
			const [bedEntry] = bedSetting({}).bedSettings

			for (const fields of [
				nozzleSetting({ diameterMm: 0.5 }),
				bedSetting({ bedType: "textured pei plate" }),
				{ nozzleSettings: [nozzleEntry, nozzleEntry] },
				{ bedSettings: [bedEntry, bedEntry] },
			]) {
				const result = yield* Effect.result(decode(fields))

				expect(Result.isFailure(result), JSON.stringify(fields)).toBe(true)
			}
		}),
	)

	it.effect("refuses a temperature outside the limits and stores nothing", () =>
		Effect.gen(function* () {
			const input = yield* decode({
				...nozzleSetting({ nozzleTemperatureC: 270 }),
				limits: {
					nozzleMinC: 230,
					nozzleMaxC: 260,
					bedMinC: 60,
					bedMaxC: 80,
					maxFlowMm3PerS: null,
					basis: "maker",
					source: "The label on the spool.",
				},
			})
			const filaments = yield* FilamentRepository

			const error = yield* Effect.flip(createFilament(input))

			expect(error._tag).toBe("TemperatureOutsideLimits")
			expect(yield* filaments.findAll()).toEqual([])
		}).pipe(Effect.provide(TestLive)),
	)

	it.effect("rejects a key that is already recorded as a conflict", () =>
		Effect.gen(function* () {
			const input = yield* Schema.decodeUnknownEffect(CreateFilamentInput)({
				key: "elegoo-rapid-petg-white",
				productLine: "elegoo-rapid-petg",
				name: "Rapid PETG White",
				brand: "ELEGOO",
				material: "PETG",
			})
			yield* createFilament(input)

			const error = yield* Effect.flip(createFilament(input))

			expect(error).toStrictEqual(new DuplicateFilamentKey({ key: input.key }))
		}).pipe(Effect.provide(TestLive)),
	)
})
