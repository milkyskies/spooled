import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option, Ref } from "effect"
import { TestClock } from "effect/testing"
import { strToU8, zipSync } from "fflate"
import { DesignId } from "../../domain/models/design"
import { PrinterReading, type PrinterState } from "../../domain/models/live-printer-status"
import { PlateRecord } from "../../domain/models/plate"
import { PlateId } from "../../domain/models/plate-id"
import { SlicedFile, SlicedFileId } from "../../domain/models/sliced-file"
import { Slug } from "../../domain/models/values"
import { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import { IdGenerator } from "../../domain/services/id-generator"
import { PrinterCommands, PrinterCommandsInMemory } from "../../domain/services/printer-commands"
import { DriverProgress } from "../../domain/services/printer-control"
import { PrinterMonitor, PrinterMonitorLive } from "../../domain/services/printer-monitor"
import { confirmPrinterCommand } from "./confirm-printer-command"
import { FailureLogDiscard } from "./fake-failure-log"
import { fakePrinterControl, makeFakeDriver } from "./fake-printer-control"
import { getPlateObjects } from "./get-plate-objects"
import { makePlates } from "./in-memory-plates"
import { skipObjects } from "./skip-objects"

const plate = new PlateRecord({
	id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1"),
	designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1"),
	designSlug: Slug.make("hooks"),
	name: "hook-coupon",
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

// Four copies of one hook on plate 2, as Studio writes slice_info.config with object labels on.
const sliceInfo = `<config>
<plate><metadata key="index" value="1"/><object identify_id="9" name="other.stl" skipped="false"/></plate>
<plate>
<metadata key="index" value="2"/>
<metadata key="label_object_enabled" value="true"/>
<object identify_id="61" name="hook.stl" skipped="false"/>
<object identify_id="75" name="hook.stl" skipped="false"/>
<object identify_id="89" name="hook.stl" skipped="false"/>
<object identify_id="103" name="hook.stl" skipped="false"/>
</plate></config>`

const picture = new Uint8Array([137, 80, 78, 71])

const archive = zipSync({
	"Metadata/slice_info.config": strToU8(sliceInfo),
	"Metadata/top_2.png": picture,
})

const copy = new SlicedFile({
	id: SlicedFileId.make("01902d4e-7a1c-7c3f-bf2a-0000000000f1"),
	filename: "hook-coupon.3mf",
	sizeBytes: archive.length,
	fingerprint: "kept",
	storedAt: new Date(0),
	bytes: archive,
})

const unused = () => Effect.die("not used")

const files = (file: Option.Option<SlicedFile>) =>
	Layer.succeed(SlicedFileRepository, {
		store: unused,
		findWithoutModelHash: unused,
		setModelHash: unused,
		storeLoose: unused,
		findForPlate: unused,
		findForPlateAt: () => Effect.succeed(file),
		find: unused,
		linkJob: unused,
		findForJob: unused,
	})

const reading = (state: PrinterState, skippedObjects: ReadonlyArray<number> = []) =>
	new PrinterReading({
		connected: true,
		state,
		plate: Option.some("hook-coupon"),
		progressPercent: Option.some(30),
		remainingMinutes: Option.some(60),
		layer: Option.some(60),
		totalLayers: Option.some(200),
		startedAt: Option.some(new Date(1000)),
		updatedAt: Option.none(),
		faults: [],
		stage: Option.none(),
		nozzle: Option.none(),
		bed: Option.none(),
		chamber: Option.none(),
		leftNozzle: Option.none(),
		rightNozzle: Option.none(),
		doorOpen: Option.none(),
		fans: [],
		speed: Option.none(),
		feeds: [],
		plateNumber: Option.some(2),
		skippedObjects,
	})

const ids = Layer.succeed(IdGenerator, { nextId: () => Effect.succeed("command-1") })

const run = <A, E>(
	test: (
		driver: Effect.Success<typeof makeFakeDriver>,
	) => Effect.Effect<
		A,
		E,
		PrinterMonitor | PrinterCommands | IdGenerator | Layer.Success<ReturnType<typeof live>>
	>,
	file: Option.Option<SlicedFile> = Option.some(copy),
) =>
	Effect.gen(function* () {
		const driver = yield* makeFakeDriver

		return yield* test(driver).pipe(Effect.provide(live(driver, file)))
	})

const live = (driver: Effect.Success<typeof makeFakeDriver>, file: Option.Option<SlicedFile>) =>
	Layer.mergeAll(
		fakePrinterControl(driver),
		PrinterCommandsInMemory,
		PrinterMonitorLive,
		ids,
		FailureLogDiscard,
		makePlates({ plates: [plate] }).live,
		files(file),
	)

const publish = (next: PrinterReading) => PrinterMonitor.use((monitor) => monitor.publish(next))

const latestState = PrinterCommands.use((commands) => commands.latest).pipe(
	Effect.map(Option.map(({ state }) => state)),
)

describe("the printing plate's objects", () => {
	it.effect(
		"lists the printing plate's objects from spooled's copy, with the skipped ones and the top view",
		() =>
			run(() =>
				Effect.gen(function* () {
					yield* publish(reading("printing", [75]))

					const listed = yield* getPlateObjects

					expect(listed.plateNumber).toBe(2)
					expect(listed.objects.map(({ id, skipped }) => [id, skipped])).toEqual([
						[61, false],
						[75, true],
						[89, false],
						[103, false],
					])
					expect(listed.picture).toEqual(Option.some("data:image/png;base64,iVBORw=="))
				}),
			),
	)

	it.effect("is not available without spooled's copy of the plate's file", () =>
		run(
			() =>
				Effect.gen(function* () {
					yield* publish(reading("printing"))

					const failed = yield* Effect.flip(getPlateObjects)

					expect(failed._tag).toBe("PlateObjectsUnavailable")
				}),
			Option.none(),
		),
	)

	it.effect("is not available while nothing prints", () =>
		run(() =>
			Effect.gen(function* () {
				yield* publish(reading("idle"))

				expect((yield* Effect.flip(getPlateObjects))._tag).toBe("PlateObjectsUnavailable")
			}),
		),
	)
})

describe("skipping objects", () => {
	it.effect("sends the plate's objects with the ids and waits for the printer's skipped list", () =>
		run((driver) =>
			Effect.gen(function* () {
				yield* publish(reading("printing"))

				const sent = yield* skipObjects({ objectIds: [75, 75] })

				expect(sent.state).toBe("pending")
				expect(sent.order).toEqual({ kind: "skip-objects", objectIds: [75] })
				expect(yield* Ref.get(driver.sent)).toEqual([
					{
						kind: "skip-objects",
						objectIds: [75],
						objects: [
							{ id: 61, name: "hook.stl" },
							{ id: 75, name: "hook.stl" },
							{ id: 89, name: "hook.stl" },
							{ id: 103, name: "hook.stl" },
						],
					},
				])

				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* confirmPrinterCommand(reading("printing"))

				expect(yield* latestState).toEqual(Option.some("pending"))

				yield* confirmPrinterCommand(reading("printing", [75]))

				expect(yield* latestState).toEqual(Option.some("confirmed"))
			}),
		),
	)

	it.effect("fails after two minutes when the printer's list never shows the skip", () =>
		run((driver) =>
			Effect.gen(function* () {
				yield* publish(reading("printing"))
				yield* skipObjects({ objectIds: [61] })
				yield* Ref.set(driver.progress, DriverProgress.Sent())
				yield* TestClock.adjust("119 seconds")

				expect(yield* latestState).toEqual(Option.some("pending"))

				yield* TestClock.adjust("1 second")

				expect(yield* latestState).toEqual(Option.some("failed"))
			}),
		),
	)

	it.effect("refuses an object that is not on the printing plate", () =>
		run((driver) =>
			Effect.gen(function* () {
				yield* publish(reading("printing"))

				const refused = yield* Effect.flip(skipObjects({ objectIds: [9] }))

				expect(refused._tag).toBe("SkipNotAllowed")
				expect(yield* Ref.get(driver.sent)).toEqual([])
			}),
		),
	)

	it.effect("refuses a skip that would leave no object, since that is a stop", () =>
		run((driver) =>
			Effect.gen(function* () {
				yield* publish(reading("printing", [61, 75]))

				const refused = yield* Effect.flip(skipObjects({ objectIds: [89, 103] }))

				expect(refused._tag).toBe("SkipNotAllowed")
				expect(yield* Ref.get(driver.sent)).toEqual([])
			}),
		),
	)

	it.effect("refuses objects the printer already skipped", () =>
		run((driver) =>
			Effect.gen(function* () {
				yield* publish(reading("paused", [61]))

				const refused = yield* Effect.flip(skipObjects({ objectIds: [61] }))

				expect(refused._tag).toBe("PrinterCommandNotAllowed")
				expect(yield* Ref.get(driver.sent)).toEqual([])
			}),
		),
	)
})
