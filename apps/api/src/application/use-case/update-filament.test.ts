import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Schema } from "effect"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import {
	type FilamentPatch,
	FilamentRepository,
} from "../../domain/repositories/filament-repository"
import { UpdateFilamentInput, updateFilament } from "./update-filament"

const makeTestLive = (patches: Array<FilamentPatch>) =>
	Layer.succeed(FilamentRepository, {
		findAll: () => Effect.die("not used"),
		findByKey: () => Effect.die("not used"),
		insert: () => Effect.die("not used"),
		update: (_key, patch) =>
			Effect.sync(() => {
				patches.push(patch)

				return Option.none()
			}),
	})

const decode = Schema.decodeUnknownEffect(UpdateFilamentInput)

describe("updateFilament", () => {
	it.effect("reports a key that no filament has", () =>
		Effect.gen(function* () {
			const input = yield* decode({ key: "no-such-filament", colourHex: "#e6e6e2" })

			const error = yield* Effect.flip(updateFilament(input))

			expect(error).toStrictEqual(new FilamentNotFound({ key: input.key }))
		}).pipe(Effect.provide(makeTestLive([]))),
	)

	it.effect("sets, clears and keeps the slicer preset, speckle colour and notes", () => {
		const patches: Array<FilamentPatch> = []
		const key = "elegoo-pla-marble"

		return Effect.gen(function* () {
			const set = yield* decode({
				key,
				slicerPreset: "Generic PLA @BBL X2D 0.4 nozzle",
				speckleColourHex: "#333333",
				notes: "Dry before printing.",
			})
			const cleared = yield* decode({
				key,
				slicerPreset: null,
				speckleColourHex: null,
				notes: null,
			})
			const kept = yield* decode({ key, material: " pla " })

			yield* Effect.flip(updateFilament(set))
			yield* Effect.flip(updateFilament(cleared))
			yield* Effect.flip(updateFilament(kept))

			expect(patches).toStrictEqual([
				{
					slicerPreset: Option.some("Generic PLA @BBL X2D 0.4 nozzle"),
					speckleColourHex: Option.some("#333333"),
					notes: Option.some("Dry before printing."),
				},
				{ slicerPreset: Option.none(), speckleColourHex: Option.none(), notes: Option.none() },
				{ material: "PLA" },
			])
		}).pipe(Effect.provide(makeTestLive(patches)))
	})

	it.effect("sets, clears and keeps the nozzle and bed temperatures", () => {
		const patches: Array<FilamentPatch> = []
		const key = "elegoo-rapid-petg-white"

		return Effect.gen(function* () {
			const set = yield* decode({ key, nozzleTemperatureC: 245, bedTemperatureC: 75 })
			const cleared = yield* decode({ key, nozzleTemperatureC: null, bedTemperatureC: null })
			const kept = yield* decode({ key, brand: "ELEGOO" })

			yield* Effect.flip(updateFilament(set))
			yield* Effect.flip(updateFilament(cleared))
			yield* Effect.flip(updateFilament(kept))

			expect(patches).toStrictEqual([
				{ nozzleTemperatureC: Option.some(245), bedTemperatureC: Option.some(75) },
				{ nozzleTemperatureC: Option.none(), bedTemperatureC: Option.none() },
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
