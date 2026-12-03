import { Schema } from "effect"
import { CompetitorSnapshotId } from "./competitor-snapshot"

export class CompetitorSnapshotNotFound extends Schema.TaggedError<CompetitorSnapshotNotFound>()(
	"CompetitorSnapshotNotFound",
	{ id: CompetitorSnapshotId },
) {
	readonly category = "missing"
	readonly retry = "after-fix"

	override get message() {
		return `No competitor snapshot has the id "${this.id}".`
	}
}
