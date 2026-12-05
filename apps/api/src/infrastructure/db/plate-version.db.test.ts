import { describe, expect, layer } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { strToU8, zipSync } from "fflate"
import { AddQueueEntryInput, addQueueEntry } from "../../application/use-case/add-queue-entry"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { deletePlateVersionPicture } from "../../application/use-case/delete-plate-version-picture"
import { getPlateVersionPicture } from "../../application/use-case/get-plate-version-picture"
import { listPlateVersions } from "../../application/use-case/list-plate-versions"
import { listQueue } from "../../application/use-case/list-queue"
import {
	MovePrintToVersionInput,
	movePrintToVersion,
} from "../../application/use-case/move-print-to-version"
import { putPlateVersionPicture } from "../../application/use-case/put-plate-version-picture"
import { readRunToStart } from "../../application/use-case/read-run-to-start"
import { RecordPrintJobInput, recordPrintJob } from "../../application/use-case/record-print-job"
import {
	SetPlateVersionMeasurementsInput,
	setPlateVersionMeasurements,
} from "../../application/use-case/set-plate-version-measurements"
import {
	SetPlateVersionVerdictInput,
	setPlateVersionVerdict,
} from "../../application/use-case/set-plate-version-verdict"
import { storeSlicedFile } from "../../application/use-case/store-sliced-file"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import {
	UpdateQueueEntryInput,
	updateQueueEntry,
} from "../../application/use-case/update-queue-entry"
import { HeldValue } from "../../domain/models/held-value"
import type { PlateId } from "../../domain/models/plate-id"
import { PrinterJobId } from "../../domain/models/print-job"
import { PrintEnd } from "../../domain/models/running-print"
import { Name, NonBlankText } from "../../domain/models/values"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import { unknownSetup } from "../../domain/services/current-setup"
import { modelChanged } from "../../domain/services/print-start-checks"
import { PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addPlate = decoded(CreatePlateInput, createPlate)
const addRun = decoded(AddQueueEntryInput, addQueueEntry)
const changeRun = decoded(UpdateQueueEntryInput, updateQueueEntry)
const changePlate = decoded(UpdatePlateInput, updatePlate)
const judge = decoded(SetPlateVersionVerdictInput, setPlateVersionVerdict)
const measure = decoded(SetPlateVersionMeasurementsInput, setPlateVersionMeasurements)
const movePrint = decoded(MovePrintToVersionInput, movePrintToVersion)
const recordJob = decoded(RecordPrintJobInput, recordPrintJob)

const modelA = "a".repeat(64)
const modelB = "b".repeat(64)

// The G-code names the slice, so other settings give other G-code.
const slice = (
	plateId: PlateId,
	upload: {
		readonly gcode: string
		readonly modelHash?: string
		readonly commit?: string
		readonly note?: string
	},
) =>
	storeSlicedFile({
		plateId,
		filename: "hook-coupon.gcode.3mf",
		bytes: zipSync({ "Metadata/plate_1.gcode": strToU8(upload.gcode) }),
		...(upload.modelHash === undefined ? {} : { modelHash: upload.modelHash }),
		...(upload.commit === undefined ? {} : { commit: NonBlankText.make(upload.commit) }),
		...(upload.note === undefined ? {} : { note: NonBlankText.make(upload.note) }),
	})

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
	layer(Layer.merge(TestLive, PrinterMonitorLive), {
		excludeTestServices: true,
		concurrent: false,
	})((it) => {
		it.effect("the first upload begins version 1 with its commit and note", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const stored = yield* slice(plate.id, {
					gcode: "G1 X1",
					modelHash: modelA,
					commit: "a1b2c3d",
					note: "Hooks 1.5 mm deep",
				})
				const [version] = yield* listPlateVersions({ plateId: plate.id })

				expect(stored).toMatchObject({ version: 1, newVersion: true, settingsOnly: false })
				expect(version?.modelHash).toStrictEqual(Option.some(modelA))
				expect(version?.commit).toStrictEqual(Option.some("a1b2c3d"))
				expect(version?.changed).toStrictEqual(Option.some("Hooks 1.5 mm deep"))
				expect(version?.slices.map((each) => each.fileId)).toStrictEqual([stored.file.id])
			}),
		)

		it.effect("the same model sliced with other settings stays on its version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				const again = yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				const settings = yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelA })
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(again).toMatchObject({ version: 1, newVersion: false, settingsOnly: false })
				expect(again.alreadyStored).toBe(true)
				expect(settings).toMatchObject({ version: 1, newVersion: false, settingsOnly: true })
				expect(versions).toHaveLength(1)
				expect(versions[0]?.slices.map((each) => [each.fileId, each.settingsOnly])).toStrictEqual([
					[settings.file.id, true],
					[first.file.id, false],
				])
			}),
		)

		it.effect("a new model begins the next version even when nothing was printed", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA, commit: "a1" })

				const second = yield* slice(plate.id, {
					gcode: "G1 X3",
					modelHash: modelB,
					commit: "b2",
					note: "Deeper hooks",
				})
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(second).toMatchObject({ version: 2, newVersion: true, settingsOnly: false })
				expect(versions.map((version) => version.number)).toStrictEqual([2, 1])
				expect(versions[0]?.commit).toStrictEqual(Option.some("b2"))
				expect(versions[1]?.commit).toStrictEqual(Option.some("a1"))
			}),
		)

		it.effect("an upload without a model hash files under the newest version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice(plate.id, { gcode: "G1 X1" })

				yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelA })

				const unnamed = yield* slice(plate.id, { gcode: "G1 X3" })
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(first).toMatchObject({ version: 1, newVersion: true })
				expect(unnamed).toMatchObject({ version: 1, newVersion: false, settingsOnly: true })
				expect(versions).toHaveLength(1)
				expect(versions[0]?.modelHash).toStrictEqual(Option.some(modelA))
			}),
		)

		it.effect("a print joins the version that was newest when it started", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })

				const job = yield* printOf("hook-coupon", 1)
				const old = yield* printOf("hook-coupon", -24 * 60)

				yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelB })

				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(versions[1]?.printJobIds).toStrictEqual([job.id])
				expect(versions[0]?.printJobIds).toStrictEqual([])
				expect(versions.flatMap((version) => version.printJobIds)).not.toContain(old.id)
			}),
		)

		it.effect("a print of a run that ended before its job is recorded keeps its version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				yield* Effect.sleep("50 millis")

				const started = new Date()
				const run = yield* startRun("hook-coupon")

				yield* endRun(run)
				yield* Effect.sleep("50 millis")
				yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelB })

				const failed = yield* recordJob({
					startedAt: started.toISOString(),
					outcome: "failed",
					purpose: "personal",
					plate: "hook-coupon",
					filaments: [],
				})
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(versions[1]?.printJobIds).toStrictEqual([failed.id])
			}),
		)

		it.effect("a run follows the newest version unless pinned to an older one", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const first = yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				const second = yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelB })
				const run = yield* addRun({ plateId: plate.id, purpose: "test", printAnyway: true })
				const [older] = (yield* listPlateVersions({ plateId: plate.id })).slice(1)

				const [following] = yield* listQueue()
				const newestStart = yield* readRunToStart(run.id)

				yield* changeRun({ id: run.id, pinnedVersionId: older?.id ?? null })

				const [pinned] = yield* listQueue()
				const pinnedStart = yield* readRunToStart(run.id)
				const job = yield* printOf("hook-coupon", 1)
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(
					Option.map(following?.version ?? Option.none(), (version) => [
						version.number,
						version.newestNumber,
					]),
				).toStrictEqual(Option.some([2, 2]))
				expect(Option.map(newestStart.file, (file) => file.id)).toStrictEqual(
					Option.some(second.file.id),
				)
				expect(
					Option.map(pinned?.version ?? Option.none(), (version) => [
						version.number,
						version.newestNumber,
					]),
				).toStrictEqual(Option.some([1, 2]))
				expect(Option.map(pinnedStart.file, (file) => file.id)).toStrictEqual(
					Option.some(first.file.id),
				)
				expect(versions[1]?.printJobIds).toStrictEqual([job.id])
			}),
		)

		it.effect("a run is not pinned to a version of another plate", () =>
			Effect.gen(function* () {
				const plate = yield* workshop
				const other = yield* addPlate({ designSlug: "banto-mount", name: "lid", outputs: [] })

				yield* slice(other.id, { gcode: "G1 X9", modelHash: modelA })

				const [foreign] = yield* listPlateVersions({ plateId: other.id })
				const run = yield* addRun({ plateId: plate.id, purpose: "test", printAnyway: true })
				const refused = yield* Effect.flip(
					changeRun({ id: run.id, pinnedVersionId: foreign?.id ?? null }),
				)

				expect(refused._tag).toBe("PlateVersionNotFound")
			}),
		)

		it.effect("a changed model stops the start of a run that follows the newest version", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelB })
				yield* changePlate({
					id: plate.id,
					slice: { current: false, changed: ["hook.step"] },
				})

				const run = yield* addRun({ plateId: plate.id, purpose: "test", printAnyway: true })
				const [following] = yield* listQueue()
				const newest = yield* readRunToStart(run.id)
				const [older] = (yield* listPlateVersions({ plateId: plate.id })).slice(1)

				yield* changeRun({ id: run.id, pinnedVersionId: older?.id ?? null })

				const pinned = yield* readRunToStart(run.id)

				expect(following?.modelChanged).toBe(true)
				expect(newest.modelChanged).toBe(true)
				expect(pinned.modelChanged).toBe(false)
				expect(modelChanged).toBe("Model changed: slice again first")
			}),
		)

		it.effect("a settings change alone does not stop the start", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })
				yield* changePlate({
					id: plate.id,
					slice: { current: false, changed: ["the plate's settings"] },
				})

				const run = yield* addRun({ plateId: plate.id, purpose: "test", printAnyway: true })

				expect((yield* readRunToStart(run.id)).modelChanged).toBe(false)
			}),
		)

		it.effect("a failed version keeps its verdict and measurements while its print succeeded", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })

				const [began] = yield* listPlateVersions({ plateId: plate.id })
				const job = yield* printOf("hook-coupon", 1)
				const id = began?.id

				if (id === undefined) return yield* Effect.die("no version")

				yield* judge({ id, verdict: "failed", reason: "the hooks do not lock" })
				yield* measure({
					id,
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

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })

				const job = yield* printOf("hook-coupon", 1)

				yield* slice(plate.id, { gcode: "G1 X2", modelHash: modelB })
				yield* slice(other.id, { gcode: "G1 X9", modelHash: modelA })

				const [second, first] = yield* listPlateVersions({ plateId: plate.id })
				const [foreign] = yield* listPlateVersions({ plateId: other.id })

				if (first === undefined || second === undefined || foreign === undefined) {
					return yield* Effect.die("missing versions")
				}

				yield* movePrint({ printJobId: job.id, versionId: second.id })

				const refused = yield* Effect.flip(movePrint({ printJobId: job.id, versionId: foreign.id }))
				const versions = yield* listPlateVersions({ plateId: plate.id })

				expect(refused._tag).toBe("PrintOfAnotherPlate")
				expect(versions[1]?.printJobIds).toStrictEqual([])
				expect(versions[0]?.printJobIds).toStrictEqual([job.id])
			}),
		)

		it.effect("keeps a preview picture of a version, replaces it and removes it", () =>
			Effect.gen(function* () {
				const plate = yield* workshop

				yield* slice(plate.id, { gcode: "G1 X1", modelHash: modelA })

				const [began] = yield* listPlateVersions({ plateId: plate.id })
				const id = began?.id

				if (id === undefined) return yield* Effect.die("no version")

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
