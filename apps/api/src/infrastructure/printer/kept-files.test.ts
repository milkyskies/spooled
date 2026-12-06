import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Result } from "effect"
import { strToU8, zipSync } from "fflate"
import { makePlates } from "../../application/use-case/in-memory-plates"
import { DesignId } from "../../domain/models/design"
import { ColourHex } from "../../domain/models/filament"
import type { FinishedPrint } from "../../domain/models/finished-print"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { PrinterJobId } from "../../domain/models/print-job"
import { ListedPrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { SlicedFile, SlicedFileId } from "../../domain/models/sliced-file"
import { SpoolId } from "../../domain/models/spool"
import { FilamentKey, Name, PositiveGrams, Slug } from "../../domain/models/values"
import { RunFileRepository } from "../../domain/repositories/run-file-repository"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { attributePrint } from "../../domain/services/attribute-print"
import { PrinterFiles, SliceUnavailable } from "../../domain/services/printer-files"
import { withKeptFiles } from "./kept-files"

const plate = new PlateRecord({
	id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1"),
	designSlug: Slug.make("cradle"),
	name: "cradle",
	minutes: Option.none(),
	notes: Option.none(),
	outputs: [],
	filaments: [],
	slice: Option.none(),
	nozzleDiameterMm: Option.none(),
	bedType: Option.none(),
	createdAt: new Date(0),
	updatedAt: new Date(0),
})

const sliceInfo = `<config><plate>
<metadata key="index" value="1"/>
<filament id="1" type="PETG" color="#000000" used_m="4" used_g="12.5"/>
<filament id="2" type="PETG" color="#FFFFFF" used_m="2" used_g="7.25"/>
</plate></config>`

// Hand-written G-code in Bambu's comment format, because no sliced multi-filament file is in the repository: four layers, filament 1 on layers 1 to 3 and filament 2 on layers 2 and 4.
const gcode = [
	"; total layer number: 4",
	"M83",
	"T0",
	"; CHANGE_LAYER\nM73 L1\nG1 E10",
	"; CHANGE_LAYER\nM73 L2\nG1 E10\nT1\nG1 E10\nT0",
	"; CHANGE_LAYER\nM73 L3\nG1 E10",
	"; CHANGE_LAYER\nM73 L4\nT1\nG1 E10\nT255",
].join("\n")

const archive = zipSync({
	"Metadata/slice_info.config": strToU8(sliceInfo),
	"Metadata/plate_1.gcode": strToU8(gcode),
})

const keptFile = new SlicedFile({
	id: SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f1"),
	filename: "cradle.3mf",
	sizeBytes: archive.length,
	fingerprint: "kept",
	storedAt: new Date(0),
	bytes: archive,
})

const blackOnlyArchive = zipSync({
	"Metadata/slice_info.config": strToU8(
		`<config><plate><metadata key="index" value="1"/><filament id="1" type="PETG" color="#000000" used_m="4" used_g="12.5"/></plate></config>`,
	),
	"Metadata/plate_1.gcode": strToU8(gcode),
})

const blackOnlyFile = new SlicedFile({
	...keptFile,
	sizeBytes: blackOnlyArchive.length,
	bytes: blackOnlyArchive,
})

const unused = () => Effect.die("not used")

const savedFileId = SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f2")

const runFirstSeenAt = new Date("2026-12-05T10:00:00Z")

// The plate's kept copy, and the file a run started outside spooled saved under its own id.
const keptRepository = (file: Option.Option<SlicedFile>, saved: Option.Option<SlicedFile>) =>
	Layer.mergeAll(
		Layer.succeed(SlicedFileRepository, {
			store: unused,
			findWithoutModelHash: unused,
			setModelHash: unused,
			storeLoose: unused,
			findForPlate: unused,
			findForPlateAt: () => Effect.succeed(file),
			find: (id) => Effect.succeed(Option.filter(saved, (found) => found.id === id)),
			linkJob: unused,
			findForJob: unused,
		}),
		Layer.succeed(RunFileRepository, {
			find: (at) =>
				Effect.succeed(
					Option.filter(saved, () => at.getTime() === runFirstSeenAt.getTime()).pipe(
						Option.map((found) => ({
							firstSeenAt: at,
							slicedFileId: Option.some(found.id),
							plateVersionId: Option.none(),
							filaments: [],
							seconds: Option.none(),
							attempts: 0,
							failure: Option.none(),
						})),
					),
				),
			saveFetched: unused,
			saveFailure: unused,
		}),
	)

const printerCannotRead = new SliceUnavailable({
	kind: "unread",
	reason: "the file is in the printer's own memory",
})

const printerFiles = Layer.succeed(PrinterFiles, {
	slicedFilaments: () => Effect.fail(printerCannotRead),
	slicedLayers: () => Effect.fail(printerCannotRead),
})

const filesWith = (
	file: Option.Option<SlicedFile>,
	saved: Option.Option<SlicedFile> = Option.none(),
) =>
	withKeptFiles.pipe(
		Layer.provide(printerFiles),
		Layer.provide(keptRepository(file, saved)),
		Layer.provide(makePlates({ plates: [plate] }).live),
	)

const print = (changes: Partial<FinishedPrint> = {}): FinishedPrint => ({
	printerJobId: PrinterJobId.make("1-0"),
	outcome: "success",
	startedAt: new Date(0),
	startKnown: true,
	finishedAt: Option.some(new Date(60_000)),
	progress: Option.some(100),
	lastLayer: Option.none(),
	layerCount: Option.none(),
	trayMapping: Option.some([0, 1]),
	file: {
		url: Option.none(),
		gcodeFile: Option.none(),
		subtaskName: Option.some("cradle"),
		plateIndex: Option.none(),
		runFirstSeenAt: Option.none(),
	},
	plate: Option.none(),
	faults: Option.none(),
	endGapSeconds: Option.none(),
	...changes,
})

const black = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c01")
const white = SpoolId.make("01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2c02")

const slot = (name: string, spool: SpoolId, key: string, colour: string | undefined = undefined) =>
	new ListedPrinterSlot({
		slot: SlotName.make(name),
		spoolId: Option.some(spool),
		filamentKey: Option.some(FilamentKey.make(key)),
		reportedMaterial: Option.map(Option.fromUndefinedOr(colour), () => "PETG"),
		reportedColourHex: Option.fromUndefinedOr(colour).pipe(
			Option.map((hex) => ColourHex.make(hex)),
		),
		reportedPresetId: Option.none(),
		reportedAt: Option.none(),
		emptySince: Option.none(),
		assignment: "manual",
		candidateSpoolIds: [],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	})

const slots = [
	slot("ams1-1", black, "elegoo-petg-black", "#000000"),
	slot("ams1-2", white, "elegoo-petg-white", "#FFFFFF"),
]

const attributed = (
	finished: FinishedPrint,
	file: Option.Option<SlicedFile>,
	readSlots: ReadonlyArray<ListedPrinterSlot> = slots,
	saved: Option.Option<SlicedFile> = Option.none(),
) =>
	Effect.gen(function* () {
		const files = yield* PrinterFiles
		const sliced = yield* files
			.slicedFilaments(finished.file, finished.startedAt)
			.pipe(Effect.result)
		const layers = yield* files
			.slicedLayers(finished.file, finished.startedAt)
			.pipe(Effect.result, Effect.map(Result.mapError(({ reason }) => reason)))

		return attributePrint(
			finished,
			Result.map(sliced, ({ filaments }) => filaments),
			readSlots,
			layers,
			Result.match(sliced, {
				onFailure: () => Option.none<string>(),
				onSuccess: ({ keptFile }) => keptFile,
			}),
		)
	}).pipe(Effect.provide(filesWith(file, saved)))

const gramsBySpool = ({ filaments }: ReturnType<typeof attributePrint>) =>
	Object.fromEntries(filaments.map(({ spoolId, grams }) => [spoolId, grams]))

describe("a print whose file the printer cannot give", () => {
	it.effect("charges each spool the grams its filament uses in the kept file", () =>
		Effect.gen(function* () {
			const result = yield* attributed(print(), Option.some(keptFile))

			expect(gramsBySpool(result)).toEqual({ [black]: 12.5, [white]: 7.25 })
			expect(result.filaments.reduce((total, { grams }) => total + grams, 0)).toBe(19.75)
			expect(result.needsReview).toBe(false)
		}),
	)

	it.effect("charges a stopped print the grams up to its layer, never more than the file's", () =>
		Effect.gen(function* () {
			const result = yield* attributed(
				print({
					outcome: "failed",
					progress: Option.some(60),
					lastLayer: Option.some(2),
					layerCount: Option.some(4),
				}),
				Option.some(keptFile),
			)
			const grams = gramsBySpool(result)

			// Filament 1 fed 10 of 30 by layer 1, then 20 of 30 by layer 2. Filament 2 fed 10 of 20 by layer 2.
			expect(grams).toEqual({ [black]: 8.33, [white]: 3.63 })
			expect(result.gramsEstimate).toEqual(Option.some("layers"))
		}),
	)

	it.effect("never charges more than the file in total, whatever layer was reached", () =>
		Effect.gen(function* () {
			for (const layer of [0, 1, 2, 3, 4, 9]) {
				const result = yield* attributed(
					print({
						outcome: "cancelled",
						lastLayer: Option.some(layer),
						layerCount: Option.some(4),
					}),
					Option.some(keptFile),
				)
				const total = result.filaments.reduce((sum, { grams }) => sum + grams, 0)

				expect(total).toBeLessThanOrEqual(19.75 + 0.01)
				expect(result.filaments.every(({ grams }) => grams > 0)).toBe(true)
			}
		}),
	)

	it.effect("keeps today's behaviour when no file is kept", () =>
		Effect.gen(function* () {
			const files = yield* PrinterFiles
			const failure = yield* files.slicedFilaments(print().file, new Date(0)).pipe(Effect.flip)

			expect(failure).toBe(printerCannotRead)
		}).pipe(Effect.provide(filesWith(Option.none()))),
	)

	it.effect("says in a remark that the grams came from the kept file", () =>
		Effect.gen(function* () {
			const result = yield* attributed(print(), Option.some(keptFile))

			expect(Option.getOrElse(result.reviewNote, () => "")).toContain(
				"came from the sliced file kept for the plate (cradle.3mf)",
			)
		}),
	)
})

describe("a kept file that may not be the file that ran", () => {
	const trustedPlate = Option.some({
		_tag: "Trusted" as const,
		plateName: Name.make("cradle"),
		filaments: [
			{ filamentKey: FilamentKey.make("elegoo-petg-black"), grams: PositiveGrams.make(12.5) },
			{ filamentKey: FilamentKey.make("elegoo-petg-white"), grams: PositiveGrams.make(7.25) },
		] as const,
	})

	it.effect("does not charge a kept file whose filaments are in another order than the trays", () =>
		Effect.gen(function* () {
			const result = yield* attributed(
				print({ trayMapping: Option.some([1, 0]) }),
				Option.some(keptFile),
			)

			expect(result.filaments).toEqual([])
			expect(result.needsReview).toBe(true)
			expect(Option.getOrElse(result.reviewNote, () => "")).toContain(
				"may not be the file that ran",
			)
		}),
	)

	it.effect("routes the plate's grams by filament key when the order differs", () =>
		Effect.gen(function* () {
			const result = yield* attributed(
				print({ trayMapping: Option.some([1, 0]), plate: trustedPlate }),
				Option.some(keptFile),
			)

			expect(gramsBySpool(result)).toEqual({ [black]: 12.5, [white]: 7.25 })
		}),
	)

	it.effect("does not charge a kept file that lacks a filament the print used", () =>
		Effect.gen(function* () {
			const result = yield* attributed(print(), Option.some(blackOnlyFile))

			expect(result.filaments).toEqual([])
			expect(result.needsReview).toBe(true)
		}),
	)

	it.effect("does not charge a kept file when the tray reported no material and colour", () =>
		Effect.gen(function* () {
			const result = yield* attributed(print(), Option.some(keptFile), [
				slot("ams1-1", black, "elegoo-petg-black"),
				slot("ams1-2", white, "elegoo-petg-white"),
			])

			expect(result.filaments).toEqual([])
			expect(result.needsReview).toBe(true)
		}),
	)

	it.effect("does not charge a kept file whose colour differs from the tray's", () =>
		Effect.gen(function* () {
			const result = yield* attributed(print(), Option.some(keptFile), [
				slot("ams1-1", black, "elegoo-petg-black", "#000000"),
				slot("ams1-2", white, "elegoo-petg-white", "#FF0000"),
			])

			expect(result.filaments).toEqual([])
		}),
	)
})

describe("a print whose run saved its file", () => {
	const savedFile = new SlicedFile({
		...blackOnlyFile,
		id: savedFileId,
		filename: "cradle.gcode.3mf",
	})
	const savedRun = (changes: Partial<FinishedPrint> = {}) =>
		print({
			file: { ...print().file, runFirstSeenAt: Option.some(runFirstSeenAt) },
			...changes,
		})

	it.effect("reads the saved file before the plate's kept copy, and names no kept file", () =>
		Effect.gen(function* () {
			const files = yield* PrinterFiles
			const read = yield* files.slicedFilaments(savedRun().file, new Date(0))

			expect(read).toStrictEqual({
				filaments: [{ id: 1, grams: 12.5, type: "PETG", colour: "#000000" }],
				keptFile: Option.none(),
			})
		}).pipe(Effect.provide(filesWith(Option.some(keptFile), Option.some(savedFile)))),
	)

	it.effect("charges the saved file's grams without checking it against the trays", () =>
		Effect.gen(function* () {
			const result = yield* attributed(
				savedRun({ trayMapping: Option.some([0]) }),
				Option.some(keptFile),
				[slot("ams1-1", black, "elegoo-petg-black")],
				Option.some(savedFile),
			)

			expect(gramsBySpool(result)).toEqual({ [black]: 12.5 })
		}),
	)

	it.effect("falls back to the plate's kept copy when the run saved no file", () =>
		Effect.gen(function* () {
			const files = yield* PrinterFiles
			const read = yield* files.slicedFilaments(savedRun().file, new Date(0))

			expect(read.keptFile).toStrictEqual(Option.some("cradle.3mf"))
		}).pipe(Effect.provide(filesWith(Option.some(keptFile)))),
	)
})
