import { DateTime, type Duration, Effect, Option, Result, Schedule } from "effect"
import { zipSync } from "fflate"
import { type DriverFailure, driverCrashed, notConfirmed } from "../../domain/models/driver-failure"
import type { Filament } from "../../domain/models/filament"
import { PrinterControlNotSetUp } from "../../domain/models/printer-command"
import { SlotReadBack, SlotReading, SlotWanted } from "../../domain/models/slot-read-back"
import type { SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import {
	PresetBundleNotFound,
	type SetStudioSlotInput,
	StudioJob,
	type StudioJobKind,
	StudioJobRefused,
	StudioJobWaiting,
	StudioPresets,
	StudioPresetsUnreadable,
} from "../../domain/models/studio-job"
import { type StudioSlot, slotNameOf } from "../../domain/models/studio-slot"
import type { DbError } from "../../domain/repositories/db-error"
import { FilamentRepository } from "../../domain/repositories/filament-repository"
import { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { FileLinks } from "../../domain/services/file-links"
import { IdGenerator } from "../../domain/services/id-generator"
import { requestPresetSync } from "../../domain/services/preset-sync"
import {
	type DriverCommand,
	type DriverProgress,
	type PresetToCompare,
	PrinterControl,
} from "../../domain/services/printer-control"
import {
	giveUp,
	judgeReading,
	ReadBackVerdict,
	reportShows,
	type SlotWrite,
} from "../../domain/services/slot-read-back"
import { studioFilamentsOf } from "../../domain/services/studio-filament"
import { PresetBundles, StudioJobs } from "../../domain/services/studio-jobs"
import { buildPreset, presetFileName } from "../../domain/services/studio-preset-bundle"
import { emptyAt, TrayReadings } from "../../domain/services/tray-readings"
import type { WrittenSlot } from "./apply-tray-report"
import { forkNoted, recordDriverFailure } from "./failure-log"
import { recordSpoolChoice } from "./load-spool"
import { readFitted } from "./read-fitted"
import { runOnDriver } from "./run-on-driver"
import { commandWindow } from "./send-printer-command"

// The driver downloads the bundle, answers Studio's import dialogs and reads Studio's folder back, which takes longer than a button press.
export const presetsWindow = "90 seconds"

// Studio's filament ids for spooled's filaments start with P, as do ids Studio makes for presets the owner saves by hand.
const spooledIdPrefix = "P"

const reportPoll = "1 second"

// The printer answers a slot change within seconds, so the read-back gives up in the same time as pause and resume.
export const readBackWindow = commandWindow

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
	recordDriverFailure(command, failure).pipe(
		Effect.andThen(settleJob(id, Option.some(failure))),
		Effect.as(Option.some(failure)),
	)

export const beginJob = (
	kind: StudioJobKind,
	presets: ReadonlyArray<string>,
	slot: Option.Option<StudioSlot>,
	readBack: Option.Option<SlotReadBack> = Option.none(),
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
			readBack,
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
): Effect.Effect<Option.Option<DriverFailure>, DbError, StudioJobs | PrinterControl> =>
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
	yield* settleByDriver(job, { kind: "presets-import", fileUrl }, presetsWindow).pipe(
		Effect.andThen(requestPresetSync("manual")),
		forkNoted("driver", "follow a presets import"),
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

		yield* settleByDriver(job, { kind: "presets-delete", names }, commandWindow).pipe(
			forkNoted("driver", "follow a presets delete"),
		)

		return job
	}).pipe(Effect.withSpan("deleteStudioPresets"))

// What the slot must report for a preset spooled lists: its studio id, material and spooled's nozzle range.
const wantedOfFilament = (filament: Filament) =>
	new SlotWanted({
		filamentId: filament.studioId,
		material: Option.some(filament.material),
		nozzleMinC: Option.map(filament.limits, ({ nozzleMinC }) => nozzleMinC),
		nozzleMaxC: Option.map(filament.limits, ({ nozzleMaxC }) => nozzleMaxC),
	})

export type Resolved = {
	readonly preset: string
	readonly wanted: SlotWanted
	readonly spoolId: Option.Option<SpoolId>
}

// Studio sends the printer the preset's own filament id as tray_info_idx: spooled's studio id for a preset it lists, or the id Studio gave a preset the owner saved by hand.
const presetTarget = (preset: string) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const { all, entries } = yield* listedFilaments
		const listed = entries.find((entry) => entry.name === preset)
		const filament = all.find((each) => each.key === listed?.filamentKey)

		if (filament !== undefined)
			return { preset, wanted: wantedOfFilament(filament), spoolId: Option.none() }

		const held = yield* control.heldPresets.pipe(
			Effect.catchTag("DriverFailed", () => Effect.succeed([])),
		)
		const filamentId = Option.flatMap(
			Option.fromNullishOr(held.find((each) => each.name === preset)),
			(found) => found.filamentId,
		)

		if (Option.isNone(filamentId))
			return yield* refused(
				`Neither spooled nor Studio knows a preset named ${preset}, so the printer's report could never confirm it`,
			)

		const wanted = new SlotWanted({
			filamentId: filamentId.value,
			material: Option.none(),
			nozzleMinC: Option.none(),
			nozzleMaxC: Option.none(),
		})

		return { preset, wanted, spoolId: Option.none() } satisfies Resolved
	})

const fittedDiameters = readFitted.pipe(
	Effect.map(({ leftNozzle, rightNozzle }) =>
		[leftNozzle, rightNozzle].flatMap(({ nozzle }) =>
			Option.toArray(Option.map(nozzle, ({ diameterMm }) => diameterMm)),
		),
	),
)

// The spool's preset as Studio shows it: the filament's only studio filament, or the one for the nozzle size fitted now.
const spoolTarget = (spoolId: SpoolId) =>
	Effect.gen(function* () {
		const spool = yield* SpoolRepository.use((spools) => spools.findById(spoolId))

		if (Option.isNone(spool)) return yield* new SpoolNotFound({ id: spoolId })

		const filament = Option.fromNullishOr(
			(yield* FilamentRepository.use((filaments) => filaments.findAll())).find(
				(each) => each.id === spool.value.filamentId,
			),
		)

		if (Option.isNone(filament)) return yield* refused("spooled has no filament for this spool")

		const entries = studioFilamentsOf(filament.value)

		if (entries.length === 0)
			return yield* refused(
				`${filament.value.name} has no Studio preset in spooled; give it a nozzle setting first`,
			)

		const diameters = entries.length === 1 ? [] : yield* fittedDiameters
		const fitting =
			entries.length === 1
				? entries
				: entries.filter((entry) => diameters.includes(entry.diameterMm))
		const names = [...new Set(fitting.map((entry) => entry.name))]
		const preset = names[0]

		if (names.length !== 1 || preset === undefined)
			return yield* refused(
				`${filament.value.name} has presets for more than one nozzle size (${entries.map((entry) => entry.name).join(", ")}), and the fitted nozzles do not pick one; name the preset instead`,
			)

		return {
			preset,
			wanted: wantedOfFilament(filament.value),
			spoolId: Option.some(spoolId),
		} satisfies Resolved
	})

// What the slot reported before the write: the latest report since the server started, or else the values stored with the slot.
const readingBefore = (slot: StudioSlot) =>
	Effect.gen(function* () {
		const readings = yield* TrayReadings
		const latest = yield* readings.latest(slotNameOf(slot))

		if (Option.isSome(latest)) return latest

		const stored = (yield* PrinterSlotRepository.use((slots) => slots.findAll())).find(
			(each) => each.slot === slotNameOf(slot),
		)

		return Option.flatMap(Option.fromNullishOr(stored), (found) =>
			// A slot waiting to release its spool keeps the values reported before the tray went empty, but the tray is empty.
			Option.isSome(found.emptySince)
				? Option.some(emptyAt(found.emptySince.value))
				: Option.map(
						found.reportedAt,
						(at) =>
							new SlotReading({
								material: found.reportedMaterial,
								colourHex: found.reportedColourHex,
								filamentId: found.reportedPresetId,
								nozzleMinC: Option.none(),
								nozzleMaxC: Option.none(),
								at,
							}),
					),
		)
	})

// A tray with no spool reports no material at all; a spool nobody named reports a blank one.
const holdsNoSpool = (slot: StudioSlot, before: Option.Option<SlotReading>) =>
	slot !== "Ext" && Option.exists(before, ({ material }) => Option.isNone(material))

const noteReported = (id: string, reading: SlotReading) =>
	StudioJobs.use((jobs) =>
		jobs.settle(
			id,
			(pending) =>
				new StudioJob({
					...pending,
					readBack: Option.map(
						pending.readBack,
						(readBack) => new SlotReadBack({ ...readBack, reported: Option.some(reading) }),
					),
				}),
		),
	)

// An automatic set meets Busy when another Studio command is running, which ends within seconds, so it waits and tries again before it shows the failure.
const busyPause = "5 seconds"

export const automaticBusyRetries = 3

const answeredBusy = (reached: Option.Option<DriverProgress>) =>
	Option.exists(reached, (each) => each._tag === "Failed" && each.failure.kind === "Busy")

// Only the printer's own report of the slot proves the write, as with pause and resume: Studio closing its popup says nothing about what the printer stored. Reports count from the moment the write began, and the window starts when Studio closed the popup.
const followSlot = (job: StudioJob, write: SlotWrite, busyRetries: number) =>
	Effect.gen(function* () {
		const readings = yield* TrayReadings
		const command: DriverCommand = { kind: "slot-set", slot: write.slot, preset: write.preset }
		const reached = yield* runOnDriver(command).pipe(
			Effect.timeoutOption(presetsWindow),
			Effect.retry({
				while: ({ failure }) => failure.kind === "Busy",
				schedule: Schedule.spaced(busyPause),
				times: busyRetries,
			}),
			Effect.repeat({
				while: answeredBusy,
				schedule: Schedule.spaced(busyPause),
				times: busyRetries,
			}),
		)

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

		const sinceWrite = readings
			.latest(slotNameOf(write.slot))
			.pipe(Effect.map(Option.filter(({ at }) => at.getTime() >= job.requestedAt.getTime())))
		const judged = sinceWrite.pipe(
			Effect.tap(
				Option.match({
					onNone: () => Effect.void,
					onSome: (reading) => noteReported(job.id, reading),
				}),
			),
			Effect.map(
				Option.match({
					onNone: () => ReadBackVerdict.Waiting(),
					onSome: (reading) => judgeReading(write, reading),
				}),
			),
		)
		const verdict = yield* judged.pipe(
			Effect.repeat({
				schedule: Schedule.spaced(reportPoll),
				until: (each) => each._tag !== "Waiting",
			}),
			Effect.timeoutOption(readBackWindow),
		)

		if (Option.isNone(verdict) || verdict.value._tag === "Waiting")
			return yield* failJob(job.id, command, giveUp(write, yield* sinceWrite))

		if (verdict.value._tag === "Failed")
			return yield* failJob(job.id, command, verdict.value.failure)

		yield* settleJob(job.id, Option.none())
	}).pipe(
		Effect.catchTag("DriverFailed", ({ failure }) =>
			failJob(job.id, { kind: "slot-set", slot: write.slot, preset: write.preset }, failure),
		),
	)

export type SlotTarget =
	| { readonly kind: "preset"; readonly preset: string }
	| { readonly kind: "spool"; readonly spoolId: SpoolId }

const resolveTarget = (target: SlotTarget) => {
	switch (target.kind) {
		case "preset":
			return presetTarget(target.preset)
		case "spool":
			return spoolTarget(target.spoolId)
		default: {
			const _exhaustive: never = target

			return _exhaustive
		}
	}
}

const waitForOtherJob =
	(retries: number) =>
	<A, E, R>(begin: Effect.Effect<A, E, R>) =>
		begin.pipe(
			Effect.retry({
				while: (error) => error instanceof StudioJobWaiting,
				schedule: Schedule.spaced(busyPause),
				times: retries,
			}),
		)

const startSlotWrite = (
	slot: StudioSlot,
	resolved: Resolved,
	before: Option.Option<SlotReading>,
	busyRetries: number,
	beginRetries: number,
) =>
	Effect.gen(function* () {
		const readBack = new SlotReadBack({
			spoolId: resolved.spoolId,
			wanted: resolved.wanted,
			before,
			reported: Option.none(),
		})
		const job = yield* beginJob(
			"slot-set",
			[resolved.preset],
			Option.some(slot),
			Option.some(readBack),
		).pipe(waitForOtherJob(beginRetries))

		yield* followSlot(
			job,
			{ slot, preset: resolved.preset, wanted: resolved.wanted, before },
			busyRetries,
		).pipe(forkNoted("driver", "follow a slot-set"))

		return job
	})

// Sets a slot's filament through Studio and reads it back from the printer. A spool named for the slot is also recorded as the slot's manual choice, so spooled, Studio and the printer agree.
export const setStudioSlot = (slot: StudioSlot, target: SlotTarget) =>
	Effect.gen(function* () {
		yield* setUpChecked

		const resolved: Resolved = yield* resolveTarget(target)
		const before = yield* readingBefore(slot)

		if (holdsNoSpool(slot, before))
			return yield* refused(`${slot} holds no spool, so there is nothing to name on the printer`)

		if (Option.isSome(resolved.spoolId))
			yield* recordSpoolChoice(slotNameOf(slot), resolved.spoolId.value)

		return yield* startSlotWrite(slot, resolved, before, 0, 0)
	}).pipe(Effect.withSpan("setStudioSlot"))

// What assigning a spool to a slot asks of the printer: nothing when the slot already reports the spool's preset, a write when it reports something else, or a refusal spooled shows on the slot when no write can name the spool.
export type SpoolWritePlan =
	| { readonly kind: "matches" }
	| {
			readonly kind: "write"
			readonly resolved: Resolved
			readonly before: Option.Option<SlotReading>
	  }
	| { readonly kind: "refused"; readonly reason: string }

export const planSpoolWrite = (slot: StudioSlot, spoolId: SpoolId) =>
	Effect.gen(function* () {
		const resolved = yield* spoolTarget(spoolId)
		const before = yield* readingBefore(slot)

		if (holdsNoSpool(slot, before))
			return {
				kind: "refused",
				reason: `${slot} holds no spool, so there is nothing to name on the printer`,
			} satisfies SpoolWritePlan

		if (Option.exists(before, (reading) => reportShows(resolved.wanted, reading)))
			return { kind: "matches" } satisfies SpoolWritePlan

		return { kind: "write", resolved, before } satisfies SpoolWritePlan
	}).pipe(
		Effect.catchTag("StudioJobRefused", ({ reason }) =>
			Effect.succeed<SpoolWritePlan>({ kind: "refused", reason }),
		),
	)

const refusedFailure = (reason: string): DriverFailure => ({
	kind: "BadRequest",
	message: reason,
	retry: "after-fix",
	fix: "Fix it in spooled, then choose the spool for the slot again",
})

const beginSpoolWrite = (slot: StudioSlot, plan: SpoolWritePlan, beginRetries: number) =>
	Effect.gen(function* () {
		switch (plan.kind) {
			case "matches":
				return
			case "write":
				yield* startSlotWrite(slot, plan.resolved, plan.before, automaticBusyRetries, beginRetries)

				return
			case "refused": {
				const job = yield* beginJob("slot-set", [], Option.some(slot)).pipe(
					waitForOtherJob(beginRetries),
				)

				yield* settleJob(job.id, Option.some(refusedFailure(plan.reason)))

				return
			}
			default: {
				const _exhaustive: never = plan

				return _exhaustive
			}
		}
	})

const otherJobKeptRunning = (slot: StudioSlot, plan: SpoolWritePlan) =>
	recordDriverFailure(
		{ kind: "slot-set", slot, preset: plan.kind === "write" ? plan.resolved.preset : "" },
		{
			kind: "Busy",
			message: `Another Studio job kept running, so spooled did not set ${slot} on the printer`,
			retry: "safe",
			fix: `Set ${slot} again with SetStudioSlot once Studio is free`,
		},
	)

// Starts the write a plan asks for, after the spool is already recorded in the slot, so the slot shows Setting as soon as the answer arrives. A refusal becomes a failed write, so the slot shows why the printer was not told. Another Studio job running is waited out a few seconds apart in the background; past that, the failure log keeps it.
export const startSpoolWrite = (slot: StudioSlot, plan: SpoolWritePlan) =>
	beginSpoolWrite(slot, plan, 0).pipe(
		Effect.catchTag("StudioJobWaiting", () =>
			beginSpoolWrite(slot, plan, automaticBusyRetries).pipe(
				Effect.catchTag("StudioJobWaiting", () => otherJobKeptRunning(slot, plan)),
				forkNoted("driver", "start an automatic slot-set"),
			),
		),
		Effect.asVoid,
		Effect.withSpan("startSpoolWrite"),
	)

export const setStudioSlotFrom = ({ slot, preset, spoolId }: SetStudioSlotInput) => {
	if (preset !== undefined && spoolId === undefined)
		return setStudioSlot(slot, { kind: "preset", preset })

	if (spoolId !== undefined && preset === undefined)
		return setStudioSlot(slot, { kind: "spool", spoolId })

	return Effect.fail(refused("Name either a preset or a spool for the slot, not both"))
}

// The slots whose latest write named a spool and has not failed, for the tray report to keep the owner's choice.
export const writtenSlots = StudioJobs.use((jobs) => jobs.slotWrites).pipe(
	Effect.map((writes) =>
		writes.flatMap((job): ReadonlyArray<WrittenSlot> => {
			if (job.state === "failed") return []

			return Option.toArray(
				Option.all({ slot: job.slot, readBack: job.readBack }).pipe(
					Option.flatMap(({ slot, readBack }) =>
						Option.map(readBack.spoolId, (spoolId) => ({
							slot: slotNameOf(slot),
							spoolId,
							filamentId: readBack.wanted.filamentId,
						})),
					),
				),
			)
		}),
	),
)

// How the latest write to each slot ended.
export const getStudioSlotWrites = StudioJobs.use((jobs) => jobs.slotWrites)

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
