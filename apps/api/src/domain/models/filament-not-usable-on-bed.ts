import { Schema } from "effect"
import { BedType } from "./bed"
import { FilamentKey } from "./values"

export class FilamentNotUsableOnBed extends Schema.TaggedError<FilamentNotUsableOnBed>()(
	"FilamentNotUsableOnBed",
	{ key: FilamentKey, bedType: BedType },
) {
	override get message() {
		return `The filament "${this.key}" must not print on ${this.bedType}, as its bedSettings say.`
	}
}
