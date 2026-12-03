import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	deleteStudioPresets,
	getStudioJob,
	importStudioPresets,
	listDriverFailures,
	listStudioPresets,
	setStudioSlot,
} from "../../application/use-case/studio-jobs"
import { getPresetSyncStatus } from "../../application/use-case/sync-studio-presets"
import { DriverFailureRecord } from "../../domain/models/driver-failure-record"
import { PresetSyncStatus } from "../../domain/models/preset-sync"
import { PrinterControlNotSetUp } from "../../domain/models/printer-command"
import {
	StudioJob,
	StudioJobRefused,
	StudioJobWaiting,
	StudioPresets,
	StudioPresetsUnreadable,
	StudioSlot,
} from "../../domain/models/studio-job"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { DriverFailureLog } from "../../domain/services/driver-failure-log"
import type { FileLinks } from "../../domain/services/file-links"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrinterControl } from "../../domain/services/printer-control"
import type { PresetBundles, StudioJobs } from "../../domain/services/studio-jobs"

const jobFailures = Schema.Union([PrinterControlNotSetUp, StudioJobWaiting, StudioJobRefused])

const jobResult =
	"The result is the job, pending at first. Read GetStudioJob a few seconds later: confirmed means the proof arrived, and failed carries error: { kind, message, retry, fix, detail }. Try again only when retry is safe. One Studio job waits at a time."

const ImportStudioPresetsTool = Tool.make("ImportStudioPresets", {
	description: `Make Bambu Studio's user filament presets match spooled's studio filaments (ListStudioFilaments). spooled builds the presets on Studio's base presets inside each filament's limits, and the Studio driver imports them with File > Import > Import Configs, overwriting presets of the same name. Confirmed means the driver read Studio's preset files back and they match. Refused when a filament has no limits or a setting is outside them. ${jobResult}`,
	success: StudioJob,
	failure: jobFailures,
})

const DeleteStudioPresetsTool = Tool.make("DeleteStudioPresets", {
	description: `Delete user filament presets from Bambu Studio by the names Studio shows, usually the leftOver list from ListStudioPresets. Refused for any name spooled still lists as a studio filament. The driver ticks exactly these presets in Studio's preset manager, checks the ticks, and deletes; any other tick fails the job with kind SelectionMismatch and both lists. Confirmed means the preset files are gone from Studio's folder. Deleting cannot be undone. ${jobResult}`,
	parameters: Schema.Struct({ names: Schema.NonEmptyArray(Schema.String) }),
	success: StudioJob,
	failure: jobFailures,
}).annotate(Tool.Destructive, true)

const SetStudioSlotTool = Tool.make("SetStudioSlot", {
	description: `Set the filament preset of one AMS slot (A1 to A4) or the external spool holder (Ext) through Studio's Device tab, by the preset's name as Studio shows it. Confirmed only when the printer's AMS report shows the slot holding the preset's filament id, within 20 seconds of Studio closing its popup. Refused when neither spooled nor Studio knows the preset. ${jobResult}`,
	parameters: Schema.Struct({ slot: StudioSlot, preset: Schema.String }),
	success: StudioJob,
	failure: jobFailures,
})

const GetStudioJobTool = Tool.make("GetStudioJob", {
	description:
		"Read the latest Studio job since the server started: an import, a delete or a slot change, pending, confirmed, or failed with error: { kind, message, retry, fix, detail }. Null when no job was asked for.",
	success: Schema.OptionFromNullOr(StudioJob),
}).annotate(Tool.Readonly, true)

const ListStudioPresetsTool = Tool.make("ListStudioPresets", {
	description:
		"Compare the user filament presets in Bambu Studio's folder on the Mac with the studio filaments spooled lists. leftOver names the presets with a spooled-style filament id that spooled no longer lists, which are the ones to delete with DeleteStudioPresets.",
	success: StudioPresets,
	failure: Schema.Union([PrinterControlNotSetUp, StudioPresetsUnreadable]),
}).annotate(Tool.Readonly, true)

const GetPresetSyncStatusTool = Tool.make("GetPresetSyncStatus", {
	description:
		"Read how spooled keeps Studio's filament presets in sync. spooled compares the presets it would import with Studio's user folder whenever a studio filament changes, every hour, and when the Studio driver answers again after it could not be reached, and imports only when they differ. lastCheck and lastImport carry the differences by preset and key (no keys means Studio lacked the whole preset). lastFailure carries the error { kind, message, retry, fix, detail }; waiting true means Studio was only busy or asleep and the next trigger tries again by itself. Auto-sync never deletes: left-over presets stay for DeleteStudioPresets. Null on a server that runs no sync, such as the MCP server on stdio.",
	success: Schema.OptionFromNullOr(PresetSyncStatus),
}).annotate(Tool.Readonly, true)

const ListDriverFailuresTool = Tool.make("ListDriverFailures", {
	description:
		"Read the latest failed Studio driver commands, newest first: when, the command, and the failure with its kind, message, retry, fix and detail. detail can name a screenshot and an accessibility tree saved on the Mac at the moment of failure. limit defaults to 50.",
	parameters: Schema.Struct({
		limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 }))),
	}),
	success: Schema.Array(DriverFailureRecord),
}).annotate(Tool.Readonly, true)

export const StudioToolkit = Toolkit.make(
	ImportStudioPresetsTool,
	DeleteStudioPresetsTool,
	SetStudioSlotTool,
	GetStudioJobTool,
	ListStudioPresetsTool,
	GetPresetSyncStatusTool,
	ListDriverFailuresTool,
)

export const StudioToolHandlersLive = StudioToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrinterControl
			| FilamentRepository
			| PrinterSlotRepository
			| DriverFailureLog
			| FileLinks
			| IdGenerator
			| StudioJobs
			| PresetBundles
		>()

		return {
			ImportStudioPresets: () =>
				importStudioPresets.pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			DeleteStudioPresets: ({ names }) =>
				deleteStudioPresets(names).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			SetStudioSlot: ({ slot, preset }) =>
				setStudioSlot(slot, preset).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetStudioJob: () => getStudioJob.pipe(Effect.provide(services)),
			ListStudioPresets: () =>
				listStudioPresets.pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			GetPresetSyncStatus: () => getPresetSyncStatus.pipe(Effect.provide(services)),
			ListDriverFailures: ({ limit }) =>
				listDriverFailures(limit ?? 50).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
