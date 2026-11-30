import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import type { FittedPosition } from "../../domain/models/fitted-position"
import { FittedItemKey } from "../../domain/models/values"
import { Transactor } from "../../domain/repositories/transactor"
import { applyFittedReport } from "./apply-fitted-report"
import { bed, type FittedStore, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { setFitted } from "./set-fitted"
import { updateBed } from "./update-bed"
import { updateNozzle } from "./update-nozzle"

const makeTestLive = (store: FittedStore) =>
	Layer.mergeAll(makeFittedLive(store), Layer.succeed(Transactor, { run: (effect) => effect }))

const set = (position: FittedPosition, key: string | null, remember?: boolean) =>
	setFitted({
		position,
		key: Option.map(Option.fromNullOr(key), (text) => FittedItemKey.make(text)),
		...(remember === undefined ? {} : { remember }),
	})

const left = nozzle(1, "left-04", { fits: "left" })
const either = nozzle(2, "either-04")
const retired = nozzle(3, "retired", { retiredAt: Option.some(new Date(0)) })
const textured = bed(4, "textured")
const retiredBed = bed(5, "old", { retiredAt: Option.some(new Date(0)) })

const leftReport = {
	position: "left-nozzle",
	diameterMm: Option.some(0.4),
	type: Option.some("HS01"),
	serial: Option.some("N-1"),
} as const

describe("setFitted", () => {
	it.effect("refuses a retired item, the wrong side and a key nothing has", () => {
		const store = makeFittedStore([left, retired], [retiredBed])

		return Effect.gen(function* () {
			const tags = yield* Effect.forEach(
				[
					set("left-nozzle", "retired"),
					set("right-nozzle", "left-04"),
					set("left-nozzle", "none"),
					set("bed", "old"),
					set("bed", "left-04"),
				],
				(attempt) => Effect.map(Effect.flip(attempt), (error) => error._tag),
			)

			expect(tags).toEqual([
				"NozzleRetired",
				"NozzleDoesNotFit",
				"NozzleNotFound",
				"BedRetired",
				"BedNotFound",
			])
			expect(store.nozzlePositions).toEqual([])
			expect(store.bedPositions).toEqual([])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("moves a nozzle that was on the other side, so it is in one place", () => {
		const store = makeFittedStore([either])

		return Effect.gen(function* () {
			yield* set("left-nozzle", "either-04")
			const fitted = yield* set("right-nozzle", "either-04")

			expect(fitted.leftNozzle.nozzle).toEqual(Option.none())
			expect(fitted.rightNozzle.nozzle).toEqual(Option.some(either))
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("keeps a position the owner emptied empty until the report changes", () => {
		const store = makeFittedStore([left])

		return Effect.gen(function* () {
			yield* applyFittedReport({ nozzles: [leftReport] })
			const emptied = yield* set("left-nozzle", null)
			yield* applyFittedReport({ nozzles: [leftReport] })

			expect(emptied.leftNozzle).toMatchObject({ nozzle: Option.none(), assignment: "manual" })
			expect(store.nozzlePositions[0]?.nozzleId).toEqual(Option.none())
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("offers to remember the reported serial, and writes it when asked to", () => {
		const store = makeFittedStore([left])

		return Effect.gen(function* () {
			yield* applyFittedReport({ nozzles: [leftReport] })
			const offered = yield* set("left-nozzle", "left-04")

			expect(offered.leftNozzle.canRemember).toBe(true)

			const remembered = yield* set("left-nozzle", "left-04", true)

			expect(remembered.leftNozzle.canRemember).toBe(false)
			expect(store.nozzles[0]?.serial).toEqual(Option.some("N-1"))
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("offers to remember the reported plate id, and writes it when asked to", () => {
		const store = makeFittedStore([], [textured])

		return Effect.gen(function* () {
			yield* applyFittedReport({ nozzles: [], bedId: Option.some("P0101") })
			const offered = yield* set("bed", "textured")

			expect(offered.bed.canRemember).toBe(true)

			yield* set("bed", "textured", true)

			expect(store.beds[0]?.reportedId).toEqual(Option.some("P0101"))
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("has nothing to remember from a blank id or from a report about another nozzle", () => {
		const store = makeFittedStore([left], [textured])

		return Effect.gen(function* () {
			const blankBed = yield* Effect.flip(set("bed", "textured", true))
			yield* applyFittedReport({
				nozzles: [{ ...leftReport, diameterMm: Option.some(0.6) }],
			})
			const another = yield* Effect.flip(set("left-nozzle", "left-04", true))

			expect([blankBed._tag, another._tag]).toEqual(["NothingToRemember", "NothingToRemember"])
			expect(store.nozzles[0]?.serial).toEqual(Option.none())
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("takes a retired nozzle and a retired build plate off the printer", () => {
		const store = makeFittedStore([left, either], [textured])

		return Effect.gen(function* () {
			yield* set("left-nozzle", "left-04")
			yield* set("bed", "textured")
			yield* applyFittedReport({ nozzles: [{ ...leftReport, serial: Option.none() }] })
			yield* updateNozzle({ key: left.key, retiredAt: Option.some(new Date(1)) })
			yield* updateBed({ key: textured.key, retiredAt: Option.some(new Date(1)) })

			// The other nozzle that agrees with the report takes the freed position.
			expect(store.nozzlePositions[0]?.nozzleId).toEqual(Option.some(either.id))
			expect(store.bedPositions[0]?.bedId).toEqual(Option.none())
		}).pipe(Effect.provide(makeTestLive(store)))
	})
})
