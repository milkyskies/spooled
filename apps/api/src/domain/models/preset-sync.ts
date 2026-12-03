import { Option, Schema } from "effect"
import { DriverFailure, type DriverFailureKind } from "./driver-failure"

// What asked for a sync: a studio filament changed, the hourly check, the driver answering again after it could not be reached, or the owner's Sync now.
export const SyncTrigger = Schema.Literals(["filament-changed", "hourly", "reconnected", "manual"])
export type SyncTrigger = typeof SyncTrigger.Type

export const PresetDifference = Schema.Struct({
	preset: Schema.String.annotate({ description: "The preset by the name Studio shows." }),
	keys: Schema.Array(Schema.String).annotate({
		description:
			"The settings Studio holds with another value than spooled would import. Empty when Studio lacks the whole preset.",
	}),
}).annotate({ identifier: "PresetDifference" })
export type PresetDifference = typeof PresetDifference.Type

export const PresetSyncState = Schema.Literals([
	"unchecked",
	"checking",
	"in-sync",
	"syncing",
	"failed",
]).annotate({
	description:
		"unchecked: no check since the server started. checking: comparing with Studio's folder. in-sync: Studio holds what spooled would import. syncing: importing the differences. failed: the last sync stopped; lastFailure says why.",
})
export type PresetSyncState = typeof PresetSyncState.Type

const Check = Schema.Struct({
	at: Schema.Date,
	differences: Schema.Array(PresetDifference),
})

const SyncFailure = Schema.Struct({
	at: Schema.Date,
	trigger: SyncTrigger,
	error: DriverFailure,
	waiting: Schema.Boolean.annotate({
		description:
			"True when Studio was only busy or out of reach, such as a dialog open or the Mac asleep. The next trigger tries again without anyone doing anything.",
	}),
})

// How spooled keeps Bambu Studio's filament presets equal to its studio filaments. Only adds and updates are automatic; deleting a left-over preset stays the owner's choice.
export class PresetSyncStatus extends Schema.Class<PresetSyncStatus>("PresetSyncStatus")({
	state: PresetSyncState,
	lastCheck: Schema.OptionFromNullOr(Check).annotate({
		description:
			"The last finished comparison with Studio's user folder, and what differed then. Empty differences mean Studio matched.",
	}),
	lastImport: Schema.OptionFromNullOr(Check).annotate({
		description: "The last import the driver confirmed, and the differences it fixed.",
	}),
	lastFailure: Schema.OptionFromNullOr(SyncFailure).annotate({
		description:
			"The last sync that stopped, kept after later successes; state says whether it is current.",
	}),
}) {}

export const uncheckedStatus = new PresetSyncStatus({
	state: "unchecked",
	lastCheck: Option.none(),
	lastImport: Option.none(),
	lastFailure: Option.none(),
})

// Studio busy with a dialog or another command, Studio closed, or the Mac out of reach: each clears without a fix, so the sync waits for the next trigger.
const waitingKinds: ReadonlySet<DriverFailureKind> = new Set([
	"Busy",
	"DialogOpen",
	"StudioMissing",
	"DriverUnreachable",
])

export const isWaiting = (failure: DriverFailure) => waitingKinds.has(failure.kind)
