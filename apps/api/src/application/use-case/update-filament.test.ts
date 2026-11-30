import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import {
	type FilamentPatch,
	FilamentRepository,
} from "../../domain/repositories/filament-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { UpdateFilamentInput, updateFilament } from "./update-filament"

const makeTestLive = (patches: Array<FilamentPatch>) =>
	Layer.mergeAll(
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(FilamentRepository, {
			findAll: () => Effect.die("not used"),
			findByKey: () => Effect.die("not used"),
			insert: () => Effect.die("not used"),
			update: (_key, patch) =>
				Effect.sync(() => {
					patches.push(patch)

					return Option.none()
				}),
		}),
	)

const decode = Schema.decodeUnknownEffect(UpdateFilamentInput)

describe("updateFilament", () => {
	it.effect("reports a key that no filament has", () =>
		Effect.gen(function* () {
			const input = yield* decode({ key: "no-such-filament", colourHex: "#e6e6e2" })

			const error = yield* Effect.flip(updateFilament(input))

			expect(error).toStrictEqual(new FilamentNotFound({ key: input.key }))
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("sets, clears and keeps the speckle colour and notes", () => {
		const patches: Array<FilamentPatch> = []
		const key = "elegoo-pla-marble"

		return Effect.gen(function* () {
			const set = yield* decode({
				key,
				speckleColourHex: "#333333",
				notes: "Dry before printing.",
			})
			const cleared = yield* decode({
				key,
				speckleColourHex: null,
				notes: null,
			})
			const kept = yield* decode({ key, material: " pla " })

			yield* Effect.flip(updateFilament(set))
			yield* Effect.flip(updateFilament(cleared))
			yield* Effect.flip(updateFilament(kept))

			expect(patches).toStrictEqual([
				{
					speckleColourHex: Option.some("#333333"),
					notes: Option.some("Dry before printing."),
				},
				{ speckleColourHex: Option.none(), notes: Option.none() },
				{ material: "PLA" },
			])
		}).pipe(Effect.provide(makeTestLive(patches)))
	})

	it.effect("replaces, empties and keeps the nozzle and build plate settings", () => {
		const patches: Array<FilamentPatch> = []
		const key = "elegoo-rapid-petg-white"

		return Effect.gen(function* () {
			const set = yield* decode({
				key,
				nozzleSettings: [
					{ diameterMm: 0.4, slicerPreset: "Generic PETG @BBL X2D", nozzleTemperatureC: 245 },
					{ diameterMm: 0.6, slicerPreset: "Generic PETG @BBL X2D 0.6", nozzleTemperatureC: null },
				],
				bedSettings: [
					{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: 75 },
					{ bedType: "Supertack Plate", usable: false, bedTemperatureC: null },
				],
			})
			const cleared = yield* decode({ key, nozzleSettings: [], bedSettings: [] })
			const kept = yield* decode({ key, brand: "ELEGOO" })

			yield* Effect.flip(updateFilament(set))
			yield* Effect.flip(updateFilament(cleared))
			yield* Effect.flip(updateFilament(kept))

			expect(patches).toStrictEqual([
				{
					nozzleSettings: [
						{
							diameterMm: 0.4,
							slicerPreset: "Generic PETG @BBL X2D",
							nozzleTemperatureC: Option.some(245),
						},
						{
							diameterMm: 0.6,
							slicerPreset: "Generic PETG @BBL X2D 0.6",
							nozzleTemperatureC: Option.none(),
						},
					],
					bedSettings: [
						{ bedType: "Textured PEI Plate", usable: true, bedTemperatureC: Option.some(75) },
						{ bedType: "Supertack Plate", usable: false, bedTemperatureC: Option.none() },
					],
				},
				{ nozzleSettings: [], bedSettings: [] },
				{ brand: "ELEGOO" },
			])
		}).pipe(Effect.provide(makeTestLive(patches)))
	})

	it.effect("clears the colour on null and leaves it alone when omitted", () => {
		const patches: Array<FilamentPatch> = []

		return Effect.gen(function* () {
			const cleared = yield* decode({ key: "genesis-pla-plus-white", colourHex: null })
			const kept = yield* decode({ key: "genesis-pla-plus-white", brand: "GENESIS" })

			yield* Effect.flip(updateFilament(cleared))
			yield* Effect.flip(updateFilament(kept))

			expect(patches[0]).toStrictEqual({ colourHex: Option.none() })
			expect(patches[1]).toStrictEqual({ brand: "GENESIS" })
		}).pipe(Effect.provide(makeTestLive(patches)))
	})
})
