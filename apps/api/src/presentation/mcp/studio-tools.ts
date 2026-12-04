import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { listFailures } from "../../application/use-case/failure-log"
import {
	deleteStudioPresets,
	getStudioJob,
	getStudioSlotWrites,
	importStudioPresets,
	listStudioPresets,
	setStudioSlotFrom,
} from "../../application/use-case/studio-jobs"
import { getPresetSyncStatus } from "../../application/use-case/sync-studio-presets"
import { Failure } from "../../domain/models/failure"
import { FailureRecord } from "../../domain/models/failure-record"
import { PresetSyncStatus } from "../../domain/models/preset-sync"
import { SetStudioSlotInput, StudioJob, StudioPresets } from "../../domain/models/studio-job"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FileLinks } from "../../domain/services/file-links"
import type { IdGenerator } from "../../domain/services/id-generator"
import type { PrinterControl } from "../../domain/services/printer-control"
import type { PresetBundles, StudioJobs } from "../../domain/services/studio-jobs"
import type { TrayReadings } from "../../domain/services/tray-readings"
import { answerTool } from "./tool-failure"

const jobResult =
	"The result is the job, pending at first. Read GetStudioJob a few seconds later: confirmed means the proof arrived, and failed carries error: { kind, message, retry, fix, detail }. Try again only when retry is safe. One Studio job waits at a time."

const ImportStudioPresetsTool = Tool.make("ImportStudioPresets", {
	description: `Make Bambu Studio's user filament presets match spooled's studio filaments (ListStudioFilaments). spooled builds the presets on Studio's base presets inside each filament's limits, and the Studio driver imports them with File > Import > Import Configs, overwriting presets of the same name. Confirmed means the driver read Studio's preset files back and they match. Refused when a filament has no limits or a setting is outside them. ${jobResult}`,
	success: StudioJob,
	failure: Failure,
})

const DeleteStudioPresetsTool = Tool.make("DeleteStudioPresets", {
	description: `Delete user filament presets from Bambu Studio by the names Studio shows, usually the leftOver list from ListStudioPresets. Refused for any name spooled still lists as a studio filament. The driver ticks exactly these presets in Studio's preset manager, checks the ticks, and deletes; any other tick fails the job with kind SelectionMismatch and both lists. Confirmed means the preset files are gone from Studio's folder. Deleting cannot be undone. ${jobResult}`,
	parameters: Schema.Struct({ names: Schema.NonEmptyArray(Schema.String) }),
	success: StudioJob,
	failure: Failure,
}).annotate(Tool.Destructive, true)

const SetStudioSlotTool = Tool.make("SetStudioSlot", {
	description: `Set the filament of one AMS slot (A1 to A4) or the external spool holder (Ext) through Studio's Device tab, by a preset's name as Studio shows it or by a spool (spoolId). For a spool, spooled picks the spool's preset for the fitted nozzle size and also records the spool in the slot, so spooled, Studio and the printer agree. Studio never sets the colour. The job's readBack says what the slot must report (filament id, material, nozzle range) and what it reported since. Confirmed only when the printer's own report of the slot shows the preset's filament id and material within 20 seconds of Studio closing its popup. Failed kinds: SlotUnchanged (the printer kept the old filament), SlotWrongFilament, SlotColourLost (the colour came back as 000000), SlotTemperaturesDiffer, NotConfirmed (no report). Refused when the slot holds no spool or neither spooled nor Studio knows the preset. ${jobResult}`,
	parameters: SetStudioSlotInput,
	success: StudioJob,
	failure: Failure,
})

const ListStudioSlotWritesTool = Tool.make("ListStudioSlotWrites", {
	description:
		"Read how the latest SetStudioSlot of each slot ended, ordered by slot: pending, confirmed, or failed with error: { kind, message, retry, fix, detail }, and the readBack with the printer's report. A slot never written is not listed. A write that a restart of spooled left pending is failed with kind ServerRestarted.",
	success: Schema.Array(StudioJob),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetStudioJobTool = Tool.make("GetStudioJob", {
	description:
		"Read the latest Studio job: an import, a delete or a slot change, pending, confirmed, or failed with error: { kind, message, retry, fix, detail }. Null when no job was asked for.",
	success: Schema.OptionFromNullOr(StudioJob),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const ListStudioPresetsTool = Tool.make("ListStudioPresets", {
	description:
		"Compare the user filament presets in Bambu Studio's folder on the Mac with the studio filaments spooled lists. leftOver names the presets with a spooled-style filament id that spooled no longer lists, which are the ones to delete with DeleteStudioPresets.",
	success: StudioPresets,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const GetPresetSyncStatusTool = Tool.make("GetPresetSyncStatus", {
	description:
		"Read how spooled keeps Studio's filament presets in sync. spooled compares the presets it would import with Studio's user folder whenever a studio filament changes, every hour, and when the Studio driver answers again after it could not be reached, and imports only when they differ. lastCheck and lastImport carry the differences by preset and key (no keys means Studio lacked the whole preset). lastFailure carries the error { kind, message, retry, fix, detail }; waiting true means Studio was only busy or asleep and the next trigger tries again by itself. Auto-sync never deletes: left-over presets stay for DeleteStudioPresets. Null on a server that runs no sync, such as the MCP server on stdio.",
	success: Schema.OptionFromNullOr(PresetSyncStatus),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const ListFailuresTool = Tool.make("ListFailures", {
	description:
		"Read the latest failures someone should look at, newest first: when, where (source: driver, http, mcp, printer-listener, camera, alerts or actions), what spooled was doing (context), and the failure with its kind, message, retry, fix and detail. A failed Studio driver command's detail can name a screenshot and an accessibility tree saved on the Mac at the moment of failure. A wrong id or a refused change is answered at once and not kept. limit defaults to 50.",
	parameters: Schema.Struct({
		limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 }))),
	}),
	success: Schema.Array(FailureRecord),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const StudioToolkit = Toolkit.make(
	ImportStudioPresetsTool,
	DeleteStudioPresetsTool,
	SetStudioSlotTool,
	ListStudioSlotWritesTool,
	GetStudioJobTool,
	ListStudioPresetsTool,
	GetPresetSyncStatusTool,
	ListFailuresTool,
)

export const StudioToolHandlersLive = StudioToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrinterControl
			| FilamentRepository
			| PrinterSlotRepository
			| FileLinks
			| IdGenerator
			| StudioJobs
			| PresetBundles
			| TrayReadings
			| SpoolRepository
			| Transactor
			| FittedRepository
			| NozzleRepository
			| BedRepository
		>()

		return {
			ImportStudioPresets: () => importStudioPresets.pipe(answerTool(services)),
			DeleteStudioPresets: ({ names }) => deleteStudioPresets(names).pipe(answerTool(services)),
			SetStudioSlot: (input) => setStudioSlotFrom(input).pipe(answerTool(services)),
			ListStudioSlotWrites: () => getStudioSlotWrites.pipe(answerTool(services)),
			GetStudioJob: () => getStudioJob.pipe(answerTool(services)),
			ListStudioPresets: () => listStudioPresets.pipe(answerTool(services)),
			GetPresetSyncStatus: () => getPresetSyncStatus.pipe(answerTool(services)),
			ListFailures: ({ limit }) => listFailures(limit ?? 50).pipe(answerTool(services)),
		}
	}),
)
