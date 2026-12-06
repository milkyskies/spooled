import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Logger, Option, Redacted, Result } from "effect"
import { TestClock } from "effect/testing"
import { strToU8, unzipSync, zipSync } from "fflate"
import { HeldValue } from "../../domain/models/held-value"
import { PlateId } from "../../domain/models/plate-id"
import { PlateVersion, PlateVersionId } from "../../domain/models/plate-version"
import { PrinterJobId } from "../../domain/models/print-job"
import { QueueEntryId } from "../../domain/models/queue-entry"
import type { CloudFileFailure, RunFile } from "../../domain/models/run-file"
import type { RunningPrint } from "../../domain/models/running-print"
import { SlicedFileId, SlicedFileInfo } from "../../domain/models/sliced-file"
import { Name } from "../../domain/models/values"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import {
	type NewSlicedFile,
	SlicedFileRepository,
} from "../../domain/repositories/sliced-file-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { CloudFileFailed, CloudFiles } from "../../domain/services/cloud-files"
import { unknownSetup } from "../../domain/services/current-setup"
import { type FailureEntry, FailureLog } from "../../domain/services/failure-log"
import { IdGenerator } from "../../domain/services/id-generator"
import { modelFingerprint } from "../../domain/services/model-fingerprint"
import { NoPlateVersions } from "./in-memory-plate-versions"
import { saveRunFiles } from "./save-run-files"

const outsidePrint = new Uint8Array(
	readFileSync(
		new URL("../../infrastructure/printer/fixtures/outside-print.gcode.3mf", import.meta.url),
	),
)

// The cut-down fixture holds no model, so this adds one, as a real file from Studio carries.
const withModel = (() => {
	const entries = unzipSync(outsidePrint)

	return zipSync({
		...entries,
		"3D/3dmodel.model": strToU8(
			'<model><resources><object id="1"><mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object></resources><build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 90 90 0"/></build></model>',
		),
	})
})()

const versionOf = (modelHash: string) =>
	new PlateVersion({
		id: PlateVersionId.make("01902d4e-7a1c-7c3f-bf2a-0000000000a2"),
		plateId: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b2"),
		number: 2,
		modelHash: Option.some(modelHash),
		commit: Option.none(),
		uncommitted: false,
		changed: Option.none(),
		verdict: "untested",
		verdictReason: Option.none(),
		measurements: [],
		printJobIds: [],
		slices: [],
		hasPicture: false,
		createdAt: firstSeenAt,
		updatedAt: firstSeenAt,
	})

const secretUrl = "https://cloud.example/print.3mf?signature=SECRET"

const firstSeenAt = new Date("2026-12-05T10:00:00Z")

const unused = () => Effect.die("not used")

const outside = (
	changes: Partial<RunningPrint["run"]> = {},
	ended: RunningPrint["ended"] = Option.none(),
): RunningPrint => ({
	run: {
		firstSeenAt,
		startSeen: true,
		printerJobId: PrinterJobId.make("job-1"),
		firstSeenPreparing: false,
		printerJobSettled: true,
		plateName: Option.some(Name.make("Elegoo spool adapter")),
		taskId: HeldValue.Unknown(),
		jobId: HeldValue.Unknown(),
		subtaskId: HeldValue.Unknown(),
		startTime: HeldValue.Unknown(),
		shownBefore: Option.none(),
		seenRunning: true,
		pastFirstLayer: true,
		progress: Option.some(10),
		lastLayer: Option.none(),
		layerCount: Option.none(),
		trayMapping: Option.none(),
		earlierFailReason: Option.none(),
		cancelled: false,
		fileUrl: Option.some(secretUrl),
		firstLayerAnnounced: true,
		plate: Option.none(),
		plateProvable: true,
		startLink: Option.none(),
		...changes,
	},
	setup: unknownSetup,
	startSlots: [],
	queueStarted: true,
	ended,
	attempts: 0,
	nextAttemptAt: Option.none(),
	lastError: Option.none(),
	updatedAt: firstSeenAt,
})

type World = {
	readonly prints: ReadonlyArray<RunningPrint>
	readonly versions?: ReadonlyArray<PlateVersion>
	readonly answer: () => Effect.Effect<Uint8Array, CloudFileFailed>
	readonly saved?: ReadonlyArray<RunFile>
}

// In-memory books, a fake cloud and a logger that keeps every line, so a test can look for the link in all of them.
const makeWorld = ({ prints, answer, saved = [], versions = [] }: World) => {
	const runFiles = new Map(saved.map((file) => [file.firstSeenAt.getTime(), file]))
	const stored: Array<NewSlicedFile> = []
	const givenToVersions: Array<{
		readonly versionId: PlateVersionId
		readonly file: NewSlicedFile
	}> = []
	const info = (file: NewSlicedFile, at: Date) =>
		new SlicedFileInfo({
			id: file.id,
			filename: file.filename,
			sizeBytes: file.bytes.length,
			fingerprint: file.fingerprint,
			storedAt: at,
		})
	const fetchedUrls: Array<Redacted.Redacted<string>> = []
	const logged: Array<string> = []
	const noted: Array<FailureEntry> = []

	const empty = (at: Date): RunFile => ({
		firstSeenAt: at,
		slicedFileId: Option.none(),
		plateVersionId: Option.none(),
		filaments: [],
		seconds: Option.none(),
		attempts: 0,
		failure: Option.none(),
	})

	const live = Layer.mergeAll(
		Layer.succeed(RunningPrintRepository, {
			findAll: () => Effect.succeed(prints),
			insert: unused,
			update: unused,
			saveFirstLayer: unused,
			saveEnd: unused,
			markQueueStarted: unused,
			recordFailure: unused,
			remove: unused,
		}),
		Layer.succeed(RunFileRepository, {
			find: (at) => Effect.sync(() => Option.fromUndefinedOr(runFiles.get(at.getTime()))),
			saveFetched: (at, file) =>
				Effect.sync(() => {
					runFiles.set(at.getTime(), {
						...(runFiles.get(at.getTime()) ?? empty(at)),
						slicedFileId: Option.some(file.slicedFileId),
						plateVersionId: file.plateVersionId,
						filaments: file.filaments,
						seconds: file.seconds,
						failure: Option.none(),
					})
				}),
			saveFailure: (at, kind) =>
				Effect.sync(() => {
					const before = runFiles.get(at.getTime()) ?? empty(at)

					runFiles.set(at.getTime(), {
						...before,
						attempts: before.attempts + 1,
						failure: Option.some(kind),
					})
				}),
		}),
		Layer.succeed(SlicedFileRepository, {
			store: (given, file, at) =>
				Effect.sync(() => {
					givenToVersions.push({ versionId: given.versionId, file })

					return { file: info(file, at), alreadyStored: false }
				}),
			findWithoutModelHash: unused,
			setModelHash: unused,
			storeLoose: (file, at) =>
				Effect.sync(() => {
					stored.push(file)

					return info(file, at)
				}),
			findForPlate: unused,
			findForPlateAt: unused,
			find: unused,
			linkJob: unused,
			findForJob: unused,
		}),
		Layer.succeed(PlateVersionRepository, {
			...NoPlateVersions,
			findByModelHash: (hash) =>
				Effect.succeed(
					Option.fromUndefinedOr(
						versions.find((version) => Option.contains(version.modelHash, hash)),
					),
				),
		}),
		Layer.succeed(CloudFiles, {
			fetch: (url) =>
				Effect.sync(() => fetchedUrls.push(url)).pipe(Effect.andThen(Effect.suspend(answer))),
		}),
		Layer.succeed(Transactor, { run: (effect) => effect }),
		Layer.succeed(IdGenerator, {
			nextId: () => Effect.succeed("01902d4e-7a1c-7c3f-bf2a-0000000000f1"),
		}),
		Layer.succeed(FailureLog, {
			record: (entry) => Effect.sync(() => void noted.push(entry)),
			latest: () => Effect.succeed([]),
		}),
		Logger.layer([Logger.map(Logger.formatLogFmt, (line) => void logged.push(line))]),
	)

	return { live, runFiles, stored, givenToVersions, fetchedUrls, logged, noted }
}

// Ten minutes into the run.
const tick = (world: ReturnType<typeof makeWorld>) =>
	TestClock.setTime(firstSeenAt.getTime() + 10 * 60_000).pipe(
		Effect.andThen(saveRunFiles),
		Effect.provide(world.live),
	)

const fileOf = (world: ReturnType<typeof makeWorld>) =>
	Option.fromUndefinedOr(world.runFiles.get(firstSeenAt.getTime()))

describe("saving the file of a print started outside spooled", () => {
	it.effect("saves the file once with its filaments and seconds, and fetches it no more", () =>
		Effect.gen(function* () {
			const world = makeWorld({ prints: [outside()], answer: () => Effect.succeed(outsidePrint) })

			yield* tick(world)
			yield* tick(world)

			expect(world.fetchedUrls).toHaveLength(1)
			expect(world.stored.map(({ filename }) => filename)).toEqual([
				"Elegoo spool adapter.gcode.3mf",
			])
			expect(fileOf(world)).toStrictEqual(
				Option.some({
					firstSeenAt,
					slicedFileId: Option.some(SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f1")),
					plateVersionId: Option.none(),
					filaments: [{ type: "PETG", colour: "#000000FF", grams: 4.63 }],
					seconds: Option.some(1163),
					attempts: 0,
					failure: Option.none(),
				}),
			)
		}),
	)

	it.effect("gives the file to the version whose model it holds, and never begins one", () =>
		Effect.gen(function* () {
			const version = versionOf(Result.getOrThrow(modelFingerprint(withModel)))
			const known = makeWorld({
				prints: [outside()],
				answer: () => Effect.succeed(withModel),
				versions: [version],
			})
			const unknown = makeWorld({
				prints: [outside()],
				answer: () => Effect.succeed(withModel),
				versions: [versionOf("0".repeat(64))],
			})

			yield* tick(known)
			yield* tick(unknown)

			expect(known.givenToVersions.map(({ versionId }) => versionId)).toEqual([version.id])
			expect(known.stored).toEqual([])
			expect(Option.flatMap(fileOf(known), ({ plateVersionId }) => plateVersionId)).toStrictEqual(
				Option.some(version.id),
			)
			expect(unknown.givenToVersions).toEqual([])
			expect(unknown.stored).toHaveLength(1)
			expect(Option.flatMap(fileOf(unknown), ({ plateVersionId }) => plateVersionId)).toStrictEqual(
				Option.none(),
			)
		}),
	)

	it.effect("saves the file of a run that has already ended, named print when it has no name", () =>
		Effect.gen(function* () {
			const ended = Option.some({ end: { _tag: "NotSeen" as const }, slots: [] })
			const world = makeWorld({
				prints: [outside({ plateName: Option.none() }, ended)],
				answer: () => Effect.succeed(outsidePrint),
			})

			yield* tick(world)

			expect(world.stored.map(({ filename }) => filename)).toEqual(["print.gcode.3mf"])
		}),
	)

	it.effect(
		"leaves alone a run spooled started, a link that is not https, an old run and a file that failed 3 times",
		() =>
			Effect.gen(function* () {
				const link = {
					startId: "start-1",
					queueEntryId: QueueEntryId.make("01902d4e-7a1c-7c3f-bf2a-0000000000e1"),
					plateId: Option.none(),
					plateName: Name.make("spool-adapter"),
				}
				const worlds = [
					makeWorld({
						prints: [outside({ startLink: Option.some(link) })],
						answer: () => Effect.succeed(outsidePrint),
					}),
					makeWorld({
						prints: [outside({ fileUrl: Option.some("http://cloud.example/print.3mf") })],
						answer: () => Effect.succeed(outsidePrint),
					}),
					makeWorld({
						prints: [outside({ firstSeenAt: new Date(firstSeenAt.getTime() - 60 * 60_000) })],
						answer: () => Effect.succeed(outsidePrint),
					}),
					makeWorld({
						prints: [outside()],
						answer: () => Effect.succeed(outsidePrint),
						saved: [
							{
								firstSeenAt,
								slicedFileId: Option.none(),
								plateVersionId: Option.none(),
								filaments: [],
								seconds: Option.none(),
								attempts: 3,
								failure: Option.some("gone"),
							},
						],
					}),
				]

				for (const world of worlds) yield* tick(world)

				expect(worlds.map((world) => world.fetchedUrls.length)).toEqual([0, 0, 0, 0])
			}),
	)

	it.effect("stores the phrase of each kind of failure and counts the attempt", () =>
		Effect.gen(function* () {
			const kinds: ReadonlyArray<CloudFileFailure> = [
				"login",
				"gone",
				"http",
				"timeout",
				"too-large",
				"network",
			]

			for (const kind of kinds) {
				const world = makeWorld({
					prints: [outside()],
					answer: () => Effect.fail(new CloudFileFailed({ kind })),
				})

				yield* tick(world)

				expect(
					Option.map(fileOf(world), ({ failure, attempts }) => ({ failure, attempts })),
				).toStrictEqual(Option.some({ failure: Option.some(kind), attempts: 1 }))
			}

			const notSliced = makeWorld({
				prints: [outside()],
				answer: () => Effect.succeed(new TextEncoder().encode("not a zip")),
			})

			yield* tick(notSliced)

			expect(Option.flatMap(fileOf(notSliced), ({ failure }) => failure)).toStrictEqual(
				Option.some("not-sliced"),
			)
			expect(notSliced.stored).toEqual([])
		}),
	)

	it.effect("keeps the link out of every stored, logged and noted text", () =>
		Effect.gen(function* () {
			const worlds = [
				makeWorld({ prints: [outside()], answer: () => Effect.succeed(outsidePrint) }),
				makeWorld({
					prints: [outside()],
					answer: () => Effect.fail(new CloudFileFailed({ kind: "login" })),
				}),
				makeWorld({
					prints: [outside()],
					answer: () => Effect.die(new Error(`fetch failed: ${secretUrl}`)),
				}),
			]

			for (const world of worlds) yield* tick(world)

			const texts = worlds.flatMap((world) => [
				...world.logged,
				...world.noted.map((entry) => JSON.stringify(entry)),
				...[...world.runFiles.values()].map((file) => JSON.stringify(file)),
				...world.stored.map(({ filename }) => filename),
			])

			expect(worlds[0]?.logged.length).toBeGreaterThan(0)
			expect(worlds[1]?.logged.length).toBeGreaterThan(0)
			expect(texts.filter((text) => text.includes("SECRET"))).toEqual([])
			expect(
				worlds.every((world) =>
					world.fetchedUrls.every((url) => Redacted.value(url) === secretUrl),
				),
			).toBe(true)
		}),
	)
})
