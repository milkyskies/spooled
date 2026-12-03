import { Schema } from "effect"
import { UpkeepLogEntryId, UpkeepTaskId } from "./upkeep"

export class UpkeepTaskNotFound extends Schema.TaggedError<UpkeepTaskNotFound>()(
	"UpkeepTaskNotFound",
	{ id: UpkeepTaskId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No upkeep task has the id "${this.id}". Use an id from the upkeep list.`
	}
}

export class UpkeepLogEntryNotFound extends Schema.TaggedError<UpkeepLogEntryNotFound>()(
	"UpkeepLogEntryNotFound",
	{ id: UpkeepLogEntryId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No upkeep log entry has the id "${this.id}". Use an id from the upkeep list.`
	}
}

export class UpkeepIntervalNeedsSource extends Schema.TaggedError<UpkeepIntervalNeedsSource>()(
	"UpkeepIntervalNeedsSource",
	{},
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return "An interval needs its source: the maker's page, another source, or the owner's approval. Give the source, or leave the interval out."
	}
}

export class UpkeepOwnerMissing extends Schema.TaggedError<UpkeepOwnerMissing>()(
	"UpkeepOwnerMissing",
	{ ownerKind: Schema.Literals(["nozzle", "bed"]) },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `A task for a ${this.ownerKind} needs the ${this.ownerKind} key.`
	}
}
