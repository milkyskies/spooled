import { Option, Schema } from "effect"
import { PlateId } from "./plate-id"
import { ReadinessCheck } from "./readiness"
import { Name } from "./values"

export class PlateNotReady extends Schema.TaggedError<PlateNotReady>()("PlateNotReady", {
	id: PlateId,
	name: Name,
	// Only the checks that did not pass.
	checks: Schema.Array(ReadinessCheck),
}) {
	readonly category = "conflict"
	readonly retry = "after-fix"

	override get message() {
		const reasons = this.checks.flatMap((check) => Option.toArray(check.detail)).join(" ")

		return `The plate "${this.name}" is not ready to print. ${reasons} Pass printAnyway as true only if the owner said to print anyway.`
	}
}
