import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Ref } from "effect"
import { RunStart } from "../../domain/models/run-start"
import { PrintChange } from "../../domain/services/print-tracker"
import { clearPlate, undoPlateClear } from "./clear-plate"
import { followPlateClearance } from "./follow-plate-clearance"
import { getPlateClearance } from "./get-plate-clearance"
import { makePlateClearance } from "./in-memory-plate-clearance"

describe("the plate's cleared state", () => {
	it.effect("is unknown before spooled has recorded anything", () =>
		Effect.gen(function* () {
			const clearance = yield* makePlateClearance
			const current = yield* getPlateClearance.pipe(Effect.provide(clearance.live))

			expect(current.state).toBe("unknown")
			expect(current.changedAt).toStrictEqual(Option.none())
		}),
	)

	it.effect("is cleared by the owner's tap, and the tap is undone with Not cleared", () =>
		Effect.gen(function* () {
			const clearance = yield* makePlateClearance

			yield* Effect.gen(function* () {
				const cleared = yield* clearPlate

				expect(cleared.state).toBe("cleared")
				expect(cleared.clearedBy).toStrictEqual(Option.some({ kind: "owner" }))
				expect(Option.isSome(cleared.changedAt)).toBe(true)

				const undone = yield* undoPlateClear

				expect(undone.state).toBe("not_cleared")
				expect(undone.clearedBy).toStrictEqual(Option.none())

				const again = yield* undoPlateClear.pipe(Effect.flip)

				expect(again._tag).toBe("PlateNotMarkedCleared")
			}).pipe(Effect.provide(clearance.live))

			expect((yield* Ref.get(clearance.log)).map(({ state }) => state)).toStrictEqual([
				"cleared",
				"not_cleared",
			])
		}),
	)

	it.effect("is in use once a print starts, which leaves no tap to undo", () =>
		Effect.gen(function* () {
			const clearance = yield* makePlateClearance

			yield* Effect.gen(function* () {
				yield* clearPlate
				yield* followPlateClearance([
					PrintChange.Started({ plateName: "hook coupon plate", start: RunStart.Unknown() }),
				])

				expect((yield* getPlateClearance).state).toBe("in_use")
				expect((yield* undoPlateClear.pipe(Effect.flip))._tag).toBe("PlateNotMarkedCleared")
			}).pipe(Effect.provide(clearance.live))

			const log = yield* Ref.get(clearance.log)

			expect(log.at(-1)?.sender).toBe("printer")
		}),
	)
})
