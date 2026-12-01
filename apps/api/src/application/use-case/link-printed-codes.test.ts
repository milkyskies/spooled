import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import type { FittedPosition } from "../../domain/models/fitted-position"
import type { NozzleReport } from "../../domain/models/fitted-report"
import { FittedItemKey } from "../../domain/models/values"
import { Transactor } from "../../domain/repositories/transactor"
import { applyFittedReport } from "./apply-fitted-report"
import { bed, type FittedStore, makeFittedLive, makeFittedStore, nozzle } from "./in-memory-fitted"
import { linkPrintedCodes } from "./link-printed-codes"
import { readFitted } from "./read-fitted"
import { setFitted } from "./set-fitted"

const makeTestLive = (store: FittedStore) =>
	Layer.mergeAll(makeFittedLive(store), Layer.succeed(Transactor, { run: (effect) => effect }))

const pick = (position: FittedPosition, key: string) =>
	setFitted({ position, key: Option.some(FittedItemKey.make(key)) })

const reportPlate = (code: string) =>
	applyFittedReport({ nozzles: [], bedId: Option.liftPredicate(code, (text) => text !== "") })

const reportNozzle = (changes: Partial<NozzleReport> = {}) =>
	applyFittedReport({
		nozzles: [
			{
				position: "left-nozzle",
				diameterMm: Option.some(0.4),
				type: Option.some("HS01"),
				serial: Option.some("N-1"),
				...changes,
			},
		],
	})

const plateCodes = (store: FittedStore) =>
	store.beds.map(({ reportedId }) => Option.getOrNull(reportedId))

const serials = (store: FittedStore) => store.nozzles.map(({ serial }) => Option.getOrNull(serial))

describe("linkPrintedCodes", () => {
	it.effect("saves the codes on the chosen items that have none, and on nothing else", () => {
		const store = makeFittedStore(
			[nozzle(1, "chosen", { fits: "left" }), nozzle(2, "spare", { fits: "left" })],
			[bed(3, "chosen-plate"), bed(4, "spare-plate")],
		)

		return Effect.gen(function* () {
			yield* reportNozzle()
			yield* reportPlate("P0101")
			yield* pick("left-nozzle", "chosen")
			yield* pick("bed", "chosen-plate")

			// Choosing alone links nothing, whatever the printer reported before.
			expect([serials(store), plateCodes(store)]).toEqual([
				[null, null],
				[null, null],
			])

			const linked = yield* linkPrintedCodes

			expect(linked).toEqual({
				leftNozzleId: Option.some(store.nozzles[0]?.id),
				rightNozzleId: Option.none(),
				bedId: Option.some(store.beds[0]?.id),
			})
			expect([serials(store), plateCodes(store)]).toEqual([
				["N-1", null],
				["P0101", null],
			])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("changes nothing the second time, and never replaces a saved code", () => {
		const store = makeFittedStore([nozzle(1, "chosen")], [bed(3, "chosen-plate")])

		return Effect.gen(function* () {
			yield* pick("left-nozzle", "chosen")
			yield* pick("bed", "chosen-plate")
			yield* reportNozzle()
			yield* reportPlate("P0101")
			yield* linkPrintedCodes
			const again = yield* linkPrintedCodes

			expect(again).toEqual({
				leftNozzleId: Option.none(),
				rightNozzleId: Option.none(),
				bedId: Option.none(),
			})

			yield* reportNozzle({ serial: Option.some("N-2") })
			yield* reportPlate("P0202")
			yield* linkPrintedCodes
			const { bed: fittedBed, leftNozzle } = yield* readFitted

			expect([serials(store), plateCodes(store)]).toEqual([["N-1"], ["P0101"]])
			expect([leftNozzle.contradicted, fittedBed.contradicted]).toEqual([true, true])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("links nothing without a chosen item", () => {
		const store = makeFittedStore([nozzle(1, "auto", { fits: "left" })], [bed(3, "unchosen-plate")])

		return Effect.gen(function* () {
			// The nozzle is matched by what it is, which is not the owner's choice.
			yield* reportNozzle()
			yield* reportPlate("P0101")
			yield* linkPrintedCodes

			expect([serials(store), plateCodes(store)]).toEqual([[null], [null]])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("links nothing without a reported code", () => {
		const store = makeFittedStore([nozzle(1, "chosen")], [bed(3, "chosen-plate")])

		return Effect.gen(function* () {
			yield* pick("left-nozzle", "chosen")
			yield* pick("bed", "chosen-plate")
			yield* linkPrintedCodes
			yield* reportNozzle({ serial: Option.none() })
			yield* reportPlate("")
			yield* linkPrintedCodes

			expect([serials(store), plateCodes(store)]).toEqual([[null], [null]])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("links no serial that belongs elsewhere or comes from another nozzle", () => {
		const store = makeFittedStore(
			[
				nozzle(1, "owner-of-serial", { serial: Option.some("N-1") }),
				nozzle(2, "chosen"),
				nozzle(3, "wide", { diameterMm: 0.6 }),
			],
			[],
		)

		return Effect.gen(function* () {
			yield* reportNozzle()
			yield* pick("left-nozzle", "chosen")
			yield* linkPrintedCodes
			yield* pick("left-nozzle", "wide")
			yield* reportNozzle({ serial: Option.some("N-2") })
			yield* pick("left-nozzle", "wide")
			yield* linkPrintedCodes

			expect(serials(store)).toEqual(["N-1", null, null])
		}).pipe(Effect.provide(makeTestLive(store)))
	})

	it.effect("gives a second build plate the same code, and then asks which one is on", () => {
		const store = makeFittedStore(
			[],
			[
				bed(3, "first", { reportedId: Option.some("P0101") }),
				bed(4, "second"),
				bed(5, "other", { reportedId: Option.some("P0202") }),
			],
		)

		return Effect.gen(function* () {
			yield* reportPlate("P0101")
			yield* pick("bed", "second")
			yield* linkPrintedCodes

			expect(plateCodes(store)).toEqual(["P0101", "P0101", "P0202"])

			yield* reportPlate("P0202")
			yield* reportPlate("P0101")
			const { bed: asked } = yield* readFitted

			expect(asked).toMatchObject({ bed: Option.none(), assignment: "asked" })
			expect(asked.candidateKeys).toEqual(["first", "second"])
		}).pipe(Effect.provide(makeTestLive(store)))
	})
})
