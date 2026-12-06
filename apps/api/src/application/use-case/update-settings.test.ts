import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { PrintJobRecord } from "../../domain/models/print-job"
import { PrintJobId } from "../../domain/models/print-job-id"
import { ElectricityYenPerKwh, type StoredSettings } from "../../domain/models/settings"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { SettingRepository } from "../../domain/repositories/setting-repository"
import { getPrintJob } from "./get-print-job"
import { updateSettings } from "./update-settings"

const jobId = PrintJobId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10")

const fourHourJob = new PrintJobRecord({
	id: jobId,
	startedAt: new Date(0),
	finishedAt: Option.none(),
	minutes: Option.some(240),
	plate: Option.none(),
	designId: Option.none(),
	designSlug: Option.none(),
	outcome: "success",
	purpose: "stock",
	failureReason: Option.none(),
	notes: Option.none(),
	source: "manual",
	printerJobId: Option.none(),
	needsReview: false,
	startedOutside: false,
	outsideStart: Option.none(),
	reviewNote: Option.none(),
	gramsEstimate: Option.none(),
	filaments: [],
	outputs: [],
	plateId: Option.none(),
	plateOutputs: [],
	leftNozzleId: Option.none(),
	rightNozzleId: Option.none(),
	bedId: Option.none(),
	leftNozzleKey: Option.none(),
	rightNozzleKey: Option.none(),
	bedKey: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const unused = () => Effect.die("not used")

const makeTestLive = () => {
	let stored: StoredSettings = {}

	return Layer.mergeAll(
		Layer.succeed(SettingRepository, {
			findStored: () => Effect.sync(() => stored),
			save: (changes) =>
				Effect.sync(() => {
					stored = { ...stored, ...changes }
				}),
		}),
		Layer.succeed(PrintJobRepository, {
			findForUpdate: unused,
			update: unused,
			countPlateRuns: unused,
			findAll: unused,
			findById: () => Effect.succeedSome(fourHourJob),
			findByPrinterJobId: unused,
			insert: unused,
		}),
	)
}

describe("updateSettings", () => {
	it.effect("reprices a recorded job and keeps the default of an unchanged setting", () =>
		Effect.gen(function* () {
			const before = yield* getPrintJob({ id: jobId })
			const settings = yield* updateSettings({
				electricityYenPerKwh: ElectricityYenPerKwh.make(40),
			})
			const after = yield* getPrintJob({ id: jobId })

			// Four hours at 150 watts is 0.6 kilowatt hours: 18.6 yen at 31 and 24 yen at 40.
			expect(before.electricityCostYen).toStrictEqual(Option.some(19))
			expect(after.electricityCostYen).toStrictEqual(Option.some(24))
			expect(settings.printerWatts).toBe(150)
		}).pipe(Effect.provide(makeTestLive())),
	)
})
