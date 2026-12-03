import { DateTime, Effect, Option, Ref, Schedule } from "effect"
import { type DriverFailure, driverCrashed } from "../../domain/models/driver-failure"
import {
	isWaiting,
	type PresetDifference,
	PresetSyncStatus,
	type SyncTrigger,
} from "../../domain/models/preset-sync"
import { FileLinks } from "../../domain/services/file-links"
import { PresetSync, requestPresetSync } from "../../domain/services/preset-sync"
import { PrintStarts } from "../../domain/services/print-starts"
import { PrinterCommands } from "../../domain/services/printer-commands"
import { type PresetComparison, PrinterControl } from "../../domain/services/printer-control"
import { PresetBundles, StudioJobs } from "../../domain/services/studio-jobs"
import { beginJob, buildPresetBundle, presetsWindow, settleByDriver } from "./studio-jobs"

export const hourlyCheck = "1 hour"

// How soon a Mac that wakes gets its presets synced.
export const reachPoll = "1 minute"

const busy: DriverFailure = {
	kind: "Busy",
	message: "Another Studio command is still running",
	retry: "safe",
	fix: "Nothing to do; spooled syncs the presets on the next trigger",
}

const unbuildable = (reason: string): DriverFailure => ({
	kind: "BadRequest",
	message: reason,
	retry: "after-fix",
	fix: "Fix the studio filament in spooled; the change syncs it",
})

const noAddress: DriverFailure = {
	kind: "BadRequest",
	message: "spooled does not know its own address, so the Studio driver cannot fetch the presets",
	retry: "after-fix",
	fix: "Set SPOOLED_URL on the server",
}

const differencesOf = ({ missing, differing }: PresetComparison): Array<PresetDifference> => [
	...missing.map((preset) => ({ preset, keys: [] })),
	...differing.map(({ name, keys }) => ({ preset: name, keys })),
]

const record = (change: (status: PresetSyncStatus) => Partial<PresetSyncStatus>) =>
	PresetSync.use((sync) =>
		sync.update((status) => new PresetSyncStatus({ ...status, ...change(status) })),
	)

const stop = (trigger: SyncTrigger, error: DriverFailure) =>
	Effect.gen(function* () {
		const at = yield* DateTime.nowAsDate

		yield* record(() => ({
			state: "failed",
			lastFailure: Option.some({ at, trigger, error, waiting: isWaiting(error) }),
		}))
	})

// Studio does one thing at a time, and a print start holds its Send dialog open between its two steps, so the sync keeps out of any of them.
const studioInUse = Effect.gen(function* () {
	const job = yield* StudioJobs.use((jobs) => jobs.latest)
	const command = yield* PrinterCommands.use((commands) => commands.latest)
	const start = yield* PrintStarts.use((starts) => starts.latest)

	return (
		Option.exists(job, ({ state }) => state === "pending") ||
		Option.exists(command, ({ state }) => state === "pending") ||
		Option.exists(start, ({ state }) => state === "preparing" || state === "starting")
	)
})

// Compares the presets spooled would import with Studio's user folder and imports them only when they differ. Only adds and updates: a preset spooled no longer lists stays in Studio until the owner removes it. A busy or sleeping Studio is recorded and left for the next trigger.
export const syncStudioPresets = (trigger: SyncTrigger) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const links = yield* FileLinks
		const bundles = yield* PresetBundles

		if (!control.setUp) return

		if (yield* studioInUse) return yield* stop(trigger, busy)

		yield* record(() => ({ state: "checking" }))

		const bundle = yield* buildPresetBundle
		const differences = differencesOf(yield* control.comparePresets(bundle.presets))
		const check = { at: yield* DateTime.nowAsDate, differences }

		if (differences.length === 0)
			return yield* record(() => ({ state: "in-sync", lastCheck: Option.some(check) }))

		yield* record(() => ({ state: "syncing", lastCheck: Option.some(check) }))

		if (!links.setUp) return yield* stop(trigger, noAddress)

		const job = yield* beginJob("presets-import", bundle.names, Option.none())

		yield* bundles.put(job.id, bundle.bytes)

		const fileUrl = yield* links.signPresetBundle(job.id)
		const failure = yield* settleByDriver(job, { kind: "presets-import", fileUrl }, presetsWindow)

		if (Option.isSome(failure)) return yield* stop(trigger, failure.value)

		const importedAt = yield* DateTime.nowAsDate

		yield* record(() => ({
			state: "in-sync",
			lastImport: Option.some({ at: importedAt, differences }),
		}))
	}).pipe(
		Effect.catchTags({
			DriverFailed: ({ failure }) => stop(trigger, failure),
			StudioJobRefused: ({ reason }) => stop(trigger, unbuildable(reason)),
			StudioJobWaiting: () => stop(trigger, busy),
			DbError: (error) =>
				stop(trigger, {
					...driverCrashed("spooled could not read its studio filaments", {
						cause: String(error),
					}).failure,
					retry: "safe",
					fix: "Check spooled's database; the next trigger tries again",
				}),
		}),
		Effect.withSpan("syncStudioPresets", { attributes: { trigger } }),
	)

// None where no sync loop runs, such as the MCP server on stdio.
export const getPresetSyncStatus = Effect.serviceOption(PresetSync).pipe(
	Effect.flatMap(
		Option.match({
			onNone: () => Effect.succeedNone,
			onSome: (sync) => sync.status.pipe(Effect.map(Option.some)),
		}),
	),
)

export const syncPresetsNow = requestPresetSync("manual").pipe(Effect.andThen(getPresetSyncStatus))

// The owner's ask outranks a filament change, which outranks the driver's return and the hour, in what the status records as the reason.
const triggerRank: ReadonlyArray<SyncTrigger> = [
	"manual",
	"filament-changed",
	"reconnected",
	"hourly",
]

const strongest = (triggers: ReadonlyArray<SyncTrigger>) =>
	triggerRank.find((trigger) => triggers.includes(trigger)) ?? "hourly"

// One sync at a time: triggers that arrive while a sync runs wait, and a burst of them runs one sync.
export const runPresetSyncs = Effect.gen(function* () {
	const sync = yield* PresetSync
	const triggers = yield* sync.next

	yield* syncStudioPresets(strongest(triggers))
}).pipe(Effect.forever)

export const checkHourly = requestPresetSync("hourly").pipe(
	Effect.repeat(Schedule.spaced(hourlyCheck)),
)

// Asks for a sync when the driver answers again after it could not be reached, either by this watch or by the last sync.
export const watchDriverReach = Effect.gen(function* () {
	const control = yield* PrinterControl
	const sync = yield* PresetSync
	const lastSeen = yield* Ref.make(Option.none<boolean>())

	const look = Effect.gen(function* () {
		const reached = yield* control.reachable.pipe(
			Effect.as(true),
			Effect.orElseSucceed(() => false),
		)
		const before = yield* Ref.getAndSet(lastSeen, Option.some(reached))
		const status = yield* sync.status
		const syncFoundItAway =
			status.state === "failed" &&
			Option.exists(status.lastFailure, ({ error }) => error.kind === "DriverUnreachable")

		if (reached && (Option.contains(before, false) || syncFoundItAway))
			yield* sync.request("reconnected")
	})

	return yield* look.pipe(Effect.repeat(Schedule.spaced(reachPoll)))
})
