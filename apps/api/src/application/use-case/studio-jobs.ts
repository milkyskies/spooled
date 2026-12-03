import { DateTime, type Duration, Effect, Option, Result, Schedule } from "effect"
import { zipSync } from "fflate"
import { type DriverFailure, driverCrashed, notConfirmed } from "../../domain/models/driver-failure"
import { PrinterControlNotSetUp } from "../../domain/models/printer-command"
import {
	PresetBundleNotFound,
	StudioJob,
	type StudioJobKind,
	StudioJobRefused,
	StudioJobWaiting,
	StudioPresets,
	StudioPresetsUnreadable,
	type StudioSlot,
	slotNameOf,
} from "../../domain/models/studio-job"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { DriverFailureLog } from "../../domain/services/driver-failure-log"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import { requestPresetSync } from "../../domain/services/preset-sync"
import {
	type DriverCommand,
	type PresetToCompare,
	PrinterControl,
} from "../../domain/services/printer-control"
import { studioFilamentsOf } from "../../domain/services/studio-filament"
import { PresetBundles, StudioJobs } from "../../domain/services/studio-jobs"
import { buildPreset, presetFileName } from "../../domain/services/studio-preset-bundle"
import { runOnDriver } from "./run-on-driver"
import { commandWindow } from "./send-printer-command"

// The driver downloads the bundle, answers Studio's import dialogs and reads Studio's folder back, which takes longer than a button press.
export const presetsWindow = "90 seconds"

// Studio's filament ids for spooled's filaments start with P, as do ids Studio makes for presets the owner saves by hand.
const spooledIdPrefix = "P"

const reportPoll = "1 second"

const setUpChecked = Effect.gen(function* () {
	const control = yield* PrinterControl

	if (!control.setUp) return yield* new PrinterControlNotSetUp()
})

const refused = (reason: string) => new StudioJobRefused({ reason })

const listedFilaments = FilamentRepository.use((filaments) => filaments.findAll()).pipe(
	Effect.map((all) => ({ all, entries: all.flatMap(studioFilamentsOf) })),
)

const settleJob = (id: string, failure: Option.Option<DriverFailure>) =>
	Effect.gen(function* () {
		const jobs = yield* StudioJobs
		const settledAt = yield* DateTime.nowAsDate

		yield* jobs.settle(
			id,
			(pending) =>
				new StudioJob({
					...pending,
					state: Option.isSome(failure) ? "failed" : "confirmed",
					error: failure,
					settledAt: Option.some(settledAt),
				}),
		)
	})

const failJob = (id: string, command: DriverCommand, failure: DriverFailure) =>
	DriverFailureLog.use((log) => log.record(command, failure)).pipe(
		Effect.andThen(settleJob(id, Option.some(failure))),
		Effect.as(Option.some(failure)),
	)

export const beginJob = (
	kind: StudioJobKind,
	presets: ReadonlyArray<string>,
	slot: Option.Option<StudioSlot>,
) =>
	Effect.gen(function* () {
		const jobs = yield* StudioJobs
		const ids = yield* IdGenerator
		const job = new StudioJob({
			id: yield* ids.nextId(),
			kind,
			state: "pending",
			presets,
			slot,
			error: Option.none(),
			requestedAt: yield* DateTime.nowAsDate,
			settledAt: Option.none(),
		})

		if (!(yield* jobs.begin(job))) return yield* new StudioJobWaiting()

		return job
	})

// Runs the command on the driver and settles the job by the driver's answer, which it also returns. Sent from the driver is the proof for presets, because the driver reads Studio's folder back before it answers.
export const settleByDriver = (
	job: StudioJob,
	command: DriverCommand,
	window: Duration.Input,
): Effect.Effect<
	Option.Option<DriverFailure>,
	never,
	StudioJobs | DriverFailureLog | PrinterControl
> =>
	Effect.gen(function* () {
		const reached = yield* runOnDriver(command).pipe(Effect.timeoutOption(window))

		if (Option.isNone(reached))
			return yield* failJob(
				job.id,
				command,
				notConfirmed(
					`The Studio driver did not finish ${command.kind} in time`,
					"safe",
					"Look at Studio's window; close nothing the owner opened, then try again",
				).failure,
			)

		if (reached.value._tag === "Failed")
			return yield* failJob(job.id, command, reached.value.failure)

		yield* settleJob(job.id, Option.none())

		return Option.none<DriverFailure>()
	}).pipe(Effect.catchTag("DriverFailed", ({ failure }) => failJob(job.id, command, failure)))

// Builds the .bbsflmt Studio imports: every studio filament spooled lists, each a stand-alone preset on top of its Studio base preset, inside the limits spooled holds for it.
export const buildPresetBundle = Effect.gen(function* () {
	const control = yield* PrinterControl
	const { all, entries } = yield* listedFilaments

	if (entries.length === 0) return yield* refused("spooled lists no studio filaments to import")

	const files: Record<string, Uint8Array> = {}
	const presets: Array<PresetToCompare> = []

	for (const entry of entries) {
		const filament = all.find((each) => each.key === entry.filamentKey)
		const base = yield* control.systemPreset(entry.basePreset)

		if (filament === undefined || Option.isNone(base))
			return yield* refused(`Bambu Studio has no preset named ${entry.basePreset}`)

		const preset = buildPreset({
			entry,
			base: base.value.settings,
			version: base.value.version,
			brand: filament.brand,
			limits: filament.limits,
		})

		if (Result.isFailure(preset)) return yield* refused(preset.failure)

		files[presetFileName(entry.name)] = new TextEncoder().encode(
			JSON.stringify(preset.success, null, 4),
		)
		presets.push({ name: entry.name, settings: preset.success })
	}

	return { names: entries.map((entry) => entry.name), presets, bytes: zipSync(files) }
})

export const importStudioPresets = Effect.gen(function* () {
	const links = yield* FileLinks
	const bundles = yield* PresetBundles

	yield* setUpChecked

	if (!links.setUp)
		return yield* refused(
			"spooled does not know its own address, so the Studio driver cannot fetch the presets",
		)

	const bundle = yield* buildPresetBundle.pipe(
		Effect.catchTag("DriverFailed", ({ failure }) => Effect.fail(refused(failure.message))),
	)
	const job = yield* beginJob("presets-import", bundle.names, Option.none())

	yield* bundles.put(job.id, bundle.bytes)

	const fileUrl = yield* links.signPresetBundle(job.id)

	// A check after the import records the presets as in sync, or names what still differs.
	yield* Effect.forkDetach(
		settleByDriver(job, { kind: "presets-import", fileUrl }, presetsWindow).pipe(
			Effect.andThen(requestPresetSync("manual")),
		),
	)

	return job
}).pipe(Effect.withSpan("importStudioPresets"))

export const deleteStudioPresets = (names: readonly [string, ...Array<string>]) =>
	Effect.gen(function* () {
		yield* setUpChecked

		const { entries } = yield* listedFilaments
		const listed = new Set(entries.map((entry) => entry.name))
		const stillListed = names.filter((name) => listed.has(name))

		if (stillListed.length > 0)
			return yield* refused(
				`spooled still lists ${stillListed.join(", ")}, so Studio must keep ${stillListed.length === 1 ? "it" : "them"}`,
			)

		const job = yield* beginJob("presets-delete", names, Option.none())

		yield* Effect.forkDetach(settleByDriver(job, { kind: "presets-delete", names }, commandWindow))

		return job
	}).pipe(Effect.withSpan("deleteStudioPresets"))

// The filament id the printer reports for a slot set to the preset: spooled's own studio id, or the id of a preset Studio holds.
const filamentIdOf = (preset: string) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const { entries } = yield* listedFilaments
		const listed = entries.find((entry) => entry.name === preset)

		if (listed !== undefined) return Option.some<string>(listed.studioId)

		const held = yield* control.heldPresets.pipe(
			Effect.catchTag("DriverFailed", () => Effect.succeed([])),
		)

		return Option.flatMap(
			Option.fromNullishOr(held.find((each) => each.name === preset)),
			(found) => found.filamentId,
		)
	})

const reportShowsSlot = (slot: StudioSlot, filamentId: string) =>
	PrinterSlotRepository.use((slots) => slots.findAll()).pipe(
		Effect.map((all) =>
			all.some(
				(each) =>
					each.slot === slotNameOf(slot) && Option.contains(each.reportedPresetId, filamentId),
			),
		),
	)

// Only the printer's AMS report proves the slot changed: Studio closing its popup says nothing about whether the printer took the setting.
const settleSlot = (job: StudioJob, slot: StudioSlot, preset: string, filamentId: string) =>
	Effect.gen(function* () {
		const command: DriverCommand = { kind: "slot-set", slot, preset }
		const reached = yield* runOnDriver(command).pipe(Effect.timeoutOption(presetsWindow))

		if (Option.isNone(reached))
			return yield* failJob(
				job.id,
				command,
				notConfirmed(
					"The Studio driver did not finish setting the slot in time",
					"safe",
					"Look at Studio's Device tab, then try again",
				).failure,
			)

		if (reached.value._tag === "Failed")
			return yield* failJob(job.id, command, reached.value.failure)

		const shown = yield* reportShowsSlot(slot, filamentId).pipe(
			Effect.repeat({ schedule: Schedule.spaced(reportPoll), until: (seen) => seen }),
			Effect.timeoutOption(commandWindow),
		)

		if (Option.isNone(shown))
			return yield* failJob(
				job.id,
				command,
				notConfirmed(
					`The printer did not report ${slot} as ${preset}`,
					"safe",
					"Look at the slot on the printer's screen; if it still shows the old filament, try again",
				).failure,
			)

		yield* settleJob(job.id, Option.none())
	}).pipe(
		Effect.catchTag("DriverFailed", ({ failure }) =>
			failJob(job.id, { kind: "slot-set", slot, preset }, failure),
		),
		Effect.catchTag("DbError", (error) =>
			failJob(
				job.id,
				{ kind: "slot-set", slot, preset },
				driverCrashed("spooled could not read the printer's slots", { cause: String(error) })
					.failure,
			),
		),
	)

export const setStudioSlot = (slot: StudioSlot, preset: string) =>
	Effect.gen(function* () {
		yield* setUpChecked

		const filamentId = yield* filamentIdOf(preset)

		if (Option.isNone(filamentId))
			return yield* refused(
				`Neither spooled nor Studio knows a preset named ${preset}, so the printer's report could never confirm it`,
			)

		const job = yield* beginJob("slot-set", [preset], Option.some(slot))

		yield* Effect.forkDetach(settleSlot(job, slot, preset, filamentId.value))

		return job
	}).pipe(Effect.withSpan("setStudioSlot"))

export const getStudioJob = StudioJobs.use((jobs) => jobs.latest)

// The presets Studio holds next to the ones spooled lists. A preset with a spooled-style id that spooled no longer lists is left over from an earlier import.
export const listStudioPresets = Effect.gen(function* () {
	const control = yield* PrinterControl

	yield* setUpChecked

	const { entries } = yield* listedFilaments
	const listed = entries.map((entry) => entry.name)
	const held = yield* control.heldPresets.pipe(
		Effect.catchTag("DriverFailed", ({ failure }) =>
			Effect.fail(new StudioPresetsUnreadable({ error: failure })),
		),
	)
	const leftOver = held
		.filter(
			(preset) =>
				!listed.includes(preset.name) &&
				Option.exists(preset.filamentId, (id) => id.startsWith(spooledIdPrefix)),
		)
		.map((preset) => preset.name)

	return new StudioPresets({ listed, held, leftOver })
}).pipe(Effect.withSpan("listStudioPresets"))

export const listDriverFailures = (limit: number) =>
	DriverFailureLog.use((log) => log.latest(limit))

// The driver fetches the bundle with a signed link, so a wrong or old signature answers as a missing bundle.
export const getPresetBundle = ({
	id,
	expires,
	signature,
}: {
	readonly id: string
	readonly expires: number
	readonly signature: string
}) =>
	Effect.gen(function* () {
		const links = yield* FileLinks
		const bundles = yield* PresetBundles
		const valid = yield* links.verifyPresetBundle({ bundleId: id, expires, signature })
		const bytes = valid ? yield* bundles.get(id) : Option.none<Uint8Array>()

		if (Option.isNone(bytes)) return yield* new PresetBundleNotFound({ id })

		return bytes.value
	})
