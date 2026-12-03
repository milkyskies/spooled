import { Schema } from "effect"
import { ListingId } from "./listing"
import { ListingFinding } from "./listing-detail"

export class ListingNotReady extends Schema.TaggedError<ListingNotReady>()("ListingNotReady", {
	id: ListingId,
	findings: Schema.Array(ListingFinding),
}) {
	readonly category = "refused"
	readonly retry = "after-fix"
	readonly fix = "Fix what the findings name, then try again"

	override get message() {
		return `The listing "${this.id}" cannot go live. ${this.findings.map((finding) => finding.message).join(" ")}`
	}
}
