import { describe, expect, layer } from "@effect/vitest"
import { Effect, Option } from "effect"
import {
	BeginPlateVersionInput,
	beginPlateVersion,
} from "../../application/use-case/begin-plate-version"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { deletePlateVersionPicture } from "../../application/use-case/delete-plate-version-picture"
import { getPlateVersionPicture } from "../../application/use-case/get-plate-version-picture"
import { listPlateVersions } from "../../application/use-case/list-plate-versions"
import {
	MovePrintToVersionInput,
	movePrintToVersion,
} from "../../application/use-case/move-print-to-version"
import { putPlateVersionPicture } from "../../application/use-case/put-plate-version-picture"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	SetPlateVersionMeasurementsInput,
	setPlateVersionMeasurements,
} from "../../application/use-case/set-plate-version-measurements"
import {
	SetPlateVersionVerdictInput,
	setPlateVersionVerdict,
} from "../../application/use-case/set-plate-version-verdict"
import { HeldValue } from "../../domain/models/held-value"
import { PrinterJobId } from "../../domain/models/print-job"
import { PrintEnd } from "../../domain/models/running-print"
import { Name } from "../../domain/models/values"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { unknownSetup } from "../../domain/services/current-setup"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addPlate = decoded(CreatePlateInput, createPlate)
const slice = decoded(BeginPlateVersionInput, beginPlateVersion)
const judge = decoded(SetPlateVersionVerdictInput, setPlateVersionVerdict)
const measure = decoded(SetPlateVersionMeasurementsInput, setPlateVersionMeasurements)
const movePrint = decoded(MovePrintToVersionInput, movePrintToVersion)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])

// The prints start a minute from now, after any version made during the test.
const printOf = (plate: string, minutesFromNow: number) =>
	recordJob({
		startedAt: new Date(Date.now() + minutesFromNow * 60_000).toISOString(),
		outcome: "success",
		purpose: "personal",
		plate,
		filaments: [],
	})

const workshop = Effect.gen(function* () {
	yield* emptyDatabase
	yield* addDesign({ slug: "banto-mount", name: "Banto mount" })

	return yield* addPlate({ designSlug: "banto-mount", name: "hook-coupon", outputs: [] })
})

// The printer has reported a print of the plate, and the print is not recorded yet.
const startRun = (plateName: string) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository
		const started = {
			run: {
				firstSeenAt: new Date(),
				startSeen: true,
				printerJobId: PrinterJobId.make("job-1"),
				firstSeenPreparing: false,
				printerJobSettled: true,
				plateName: Option.some(Name.make(plateName)),
				taskId: HeldValue.Unknown(),
				jobId: HeldValue.Unknown(),
				subtaskId: HeldValue.Unknown(),
				startTime: HeldValue.Unknown(),
				shownBefore: Option.none(),
				seenRunning: true,
				pastFirstLayer: false,
				progress: Option.some(1),
				trayMapping: Option.none(),
				earlierFailReason: Option.none(),
				cancelled: false,
				fileUrl: Option.none(),
				firstLayerAnnounced: false,
				plate: Option.none(),
				plateProvable: true,
				lastLayer: Option.none(),
				layerCount: Option.none(),
			},
			setup: unknownSetup,
			startSlots: [],
		}

		yield* running.insert(started)

		return started
	})

// The printer has reported the end of the run, and the job is not recorded yet.
const endRun = (started: Effect.Success<ReturnType<typeof startRun>>) =>
	Effect.gen(function* () {
		const running = yield* RunningPrintRepository

		yield* running.saveEnd(started, { end: PrintEnd.cases.NotSeen.make({}), slots: [] })
	})

describe.skipIf(Option.isNone(testDatabaseUrl))("versions of a plate, against Postgres", () => {
	layer(TestLive, { excludeTestServices: true, concurrent: false })((it) => {
		it.effect("slicing twice before any print leaves one version with the newest slice", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice({ plateId: plate.id, commit: "a1", changed: "hooks 1.5 mm" })
				const second = yield* slice({ plateId: plate.id, commit: "a2", changed: "hooks 2 mm" })
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(first.began).toBe(true)
				expect(second.began).toBe(false)
				expect(versions).toHaveLength(1)
				expect(versions[0]?.number).toBe(1)
				expect(versions[0]?.commit).toStrictEqual(Option.some("a2"))
			}),
		)

		it.effect("slicing after a print begins version 2 and the print stays on version 1", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice({ plateId: plate.id, commit: "a1", uncommitted: true })
				const job = yield* printOf("hook-coupon", 1)
				const second = yield* slice({ plateId: plate.id, commit: "a2", changed: "deeper hooks" })
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(second.began).toBe(true)
				expect(second.version.number).toBe(2)
				expect(versions.map((version) => version.number)).toStrictEqual([2, 1])
				expect(versions[1]?.id).toBe(first.version.id)
				expect(versions[1]?.uncommitted).toBe(true)
				expect(versions[1]?.printJobIds).toStrictEqual([job.id])
				expect(versions[0]?.printJobIds).toStrictEqual([])
			}),
		)

		it.effect(
			"a slice made while a print runs begins a version, so the failure stays on the old one",
			() =>
				Effect.gen(function* () {
					const plate = yield* workshop
					const first = yield* slice({ plateId: plate.id, commit: "a1" })

					yield* Effect.sleep("50 millis")

					const started = new Date()

					yield* startRun("hook-coupon")
					yield* Effect.sleep("50 millis")

					const second = yield* slice({ plateId: plate.id, commit: "a2" })
					const failed = yield* recordJob({
						startedAt: started.toISOString(),
						outcome: "failed",
						purpose: "personal",
						plate: "hook-coupon",
						filaments: [],
					})
					const later = yield* printOf("hook-coupon", 1)
					const versions = yield* listPlateVersions({ plateId: plate.id })
					const old = versions.find((version) => version.id === first.version.id)
					const newest = versions.find((version) => version.id === second.version.id)

					expect(second.began).toBe(true)
					expect(versions.map((version) => version.number)).toStrictEqual([2, 1])
					expect(old?.commit).toStrictEqual(Option.some("a1"))
					expect(old?.printJobIds).toStrictEqual([failed.id])
					expect(newest?.commit).toStrictEqual(Option.some("a2"))
					expect(newest?.printJobIds).toStrictEqual([later.id])
				}),
		)

		it.effect(
			"a slice made after the run ended and before its job is recorded still begins a version",
			() =>
				Effect.gen(function* () {
					const plate = yield* workshop
					const first = yield* slice({ plateId: plate.id, commit: "a1" })

					yield* Effect.sleep("50 millis")

					const started = new Date()
					const run = yield* startRun("hook-coupon")

					yield* endRun(run)
					yield* Effect.sleep("50 millis")

					const second = yield* slice({ plateId: plate.id, commit: "a2" })
					const failed = yield* recordJob({
						startedAt: started.toISOString(),
						outcome: "failed",
						purpose: "personal",
						plate: "hook-coupon",
						filaments: [],
					})
					const versions = yield* listPlateVersions({ plateId: plate.id })

					expect(second.began).toBe(true)
					expect(
						versions.find((version) => version.id === first.version.id)?.printJobIds,
					).toStrictEqual([failed.id])
					expect(
						versions.find((version) => version.id === second.version.id)?.commit,
					).toStrictEqual(Option.some("a2"))
				}),
		)

		it.effect("a run of another plate does not stop a slice from replacing the version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice({ plateId: plate.id, commit: "a1" })
				yield* startRun("cable-clips")

				const second = yield* slice({ plateId: plate.id, commit: "a2" })

				expect(second.began).toBe(false)
			}),
		)

		it.effect("a print that started before the newest version joins the one before it", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice({ plateId: plate.id, commit: "a1" })
				const long = yield* printOf("hook-coupon", 1)

				yield* slice({ plateId: plate.id, commit: "a2" })

				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(versions).toHaveLength(2)
				expect(
					versions.find((version) => version.id === first.version.id)?.printJobIds,
				).toStrictEqual([long.id])
			}),
		)

		it.effect("a print from before the plate's first version joins no version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice({ plateId: plate.id, commit: "a1" })
				yield* printOf("hook-coupon", -24 * 60)

				const [version] = yield* listPlateVersions({ plateId: plate.id })

				expect(version?.printJobIds).toStrictEqual([])
			}),
		)

		it.effect("a failed version keeps its verdict and measurements while its print succeeded", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const began = yield* slice({ plateId: plate.id, commit: "a1" })
				const job = yield* printOf("hook-coupon", 1)

				yield* judge({ id: began.version.id, verdict: "failed", reason: "the hooks do not lock" })
				yield* measure({
					id: began.version.id,
					measurements: [{ name: "gap between the hooks", designedMm: 93, measuredMm: 92.9 }],
				})

				const [version] = yield* listPlateVersions({ plateId: plate.id })

				expect(job.outcome).toBe("success")
				expect(version?.verdict).toBe("failed")
				expect(version?.verdictReason).toStrictEqual(Option.some("the hooks do not lock"))
				expect(version?.measurements[0]?.measuredMm).toBe(92.9)
			}),
		)

		it.effect("a print moves to another version of its own plate only", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const other = yield* addPlate({ designSlug: "banto-mount", name: "lid", outputs: [] })
				const first = yield* slice({ plateId: plate.id, commit: "a1" })
				const job = yield* printOf("hook-coupon", 1)
				const second = yield* slice({ plateId: plate.id, commit: "a2" })
				const foreign = yield* slice({ plateId: other.id, commit: "b1" })

				yield* movePrint({ printJobId: job.id, versionId: second.version.id })

				const refused = yield* Effect.flip(
					movePrint({ printJobId: job.id, versionId: foreign.version.id }),
				)
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(refused._tag).toBe("PrintOfAnotherPlate")
				expect(
					versions.find((version) => version.id === first.version.id)?.printJobIds,
				).toStrictEqual([])
				expect(
					versions.find((version) => version.id === second.version.id)?.printJobIds,
				).toStrictEqual([job.id])
			}),
		)

		it.effect("keeps a preview picture of a version, replaces it and removes it", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const began = yield* slice({ plateId: plate.id, commit: "a1" })
				const id = began.version.id

				const put = yield* putPlateVersionPicture({ id, bytes: pngBytes })
				const stored = yield* getPlateVersionPicture({ id })
				const notAPicture = yield* Effect.flip(
					putPlateVersionPicture({ id, bytes: new Uint8Array([1, 2, 3]) }),
				)
				const removed = yield* deletePlateVersionPicture({ id })
				const missing = yield* Effect.flip(getPlateVersionPicture({ id }))

				expect(put.hasPicture).toBe(true)
				expect(stored.contentType).toBe("image/png")
				expect(notAPicture._tag).toBe("UnsupportedPicture")
				expect(removed.hasPicture).toBe(false)
				expect(missing._tag).toBe("PlateVersionPictureNotFound")
			}),
		)
	})
})
