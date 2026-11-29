import { Schema } from "effect"

export class DefectMustRemoveStock extends Schema.TaggedError<DefectMustRemoveStock>()(
	"DefectMustRemoveStock",
	{ quantity: Schema.Int },
) {
	override get message() {
		return `A defect takes items out of stock, so its quantity must be negative, not ${this.quantity}.`
	}
}
