import { Schema } from "effect"
import { BedType } from "./bed"
import { FilamentKey } from "./values"

export class FilamentNotUsableOnBed extends Schema.TaggedError<FilamentNotUsableOnBed>()(
	"FilamentNotUsableOnBed",
	{ key: FilamentKey, bedType: BedType },
) {
	readonly category = "refused"
	readonly retry = "after-fix"
	readonly fix = "Pick another build plate, or change the filament's bedSettings"

	override get message() {
		return `The filament "${this.key}" must not print on ${this.bedType}, as its bedSettings say.`
	}
}
