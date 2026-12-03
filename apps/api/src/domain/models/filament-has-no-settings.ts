import { Schema } from "effect"
import { NozzleDiameterMm } from "./nozzle"
import { FilamentKey } from "./values"

export class FilamentHasNoSettings extends Schema.TaggedError<FilamentHasNoSettings>()(
	"FilamentHasNoSettings",
	{ key: FilamentKey, diameterMm: NozzleDiameterMm },
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		return `The filament "${this.key}" has no settings for a ${this.diameterMm} mm nozzle, so there is nothing to test. Add them to its nozzleSettings first.`
	}
}
