import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { clearPlate, undoPlateClear } from "../../application/use-case/clear-plate"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { getPlateClearance } from "../../application/use-case/get-plate-clearance"
import { readRunToStart } from "../../application/use-case/read-run-to-start"
import { storeSlicedFile } from "../../application/use-case/store-sliced-file"
import { exampleSlicedFile } from "../../domain/services/example-sliced-file"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addPlate = decoded(CreatePlateInput, createPlate)
const addRun = decoded(AddQueueEntryInput, addQueueEntry)

describe.skipIf(Option.isNone(testDatabaseUrl))("starting a print, against Postgres", () => {
	layer(TestLive)((it) => {
		it.effect("keeps the plate's state and who cleared it across reads", () =>
			Effect.gen(function* () {
				yield* emptyDatabase

				expect((yield* getPlateClearance).state).toBe("unknown")

				yield* clearPlate

				const cleared = yield* getPlateClearance

				expect(cleared.state).toBe("cleared")
				expect(cleared.clearedBy).toStrictEqual(Option.some({ kind: "owner" }))

				yield* undoPlateClear

				expect((yield* getPlateClearance).state).toBe("not_cleared")
			}),
		)

		it.effect("reads a run with its latest kept file and the plate inside it", () =>
			Effect.gen(function* () {
				yield* emptyDatabase
				yield* addDesign({ slug: "hooks", name: "Hooks" })

				const plate = yield* addPlate({
					designSlug: "hooks",
					name: "coupon",
					outputs: [],
					filaments: [],
				})
				const run = yield* addRun({ plateId: plate.id, purpose: "test", printAnyway: true })

				expect(Option.isNone((yield* readRunToStart(run.id)).file)).toBe(true)

				const stored = yield* storeSlicedFile({
					plateId: plate.id,
					filename: "coupon.gcode.3mf",
					bytes: exampleSlicedFile({ gcode: "G28", model: "coupon", plate: 3 }),
				})
				const toStart = yield* readRunToStart(run.id)

				expect(toStart.file).toStrictEqual(Option.some({ id: stored.file.id, plate: 3 }))
				expect(toStart.plateName).toStrictEqual(Option.some("coupon"))
				expect(toStart.status).toBe("queued")
			}),
		)
	})
})
