import { Schema } from "effect"
import { FilamentKey } from "./values"

export class TemperatureOutsideLimits extends Schema.TaggedError<TemperatureOutsideLimits>()(
	"TemperatureOutsideLimits",
	{
		key: FilamentKey,
		setting: Schema.Literals(["nozzleTemperatureC", "bedTemperatureC"]),
		// The nozzle diameter or the build plate type the temperature belongs to.
		settingFor: Schema.String,
		temperatureC: Schema.Int,
		limit: Schema.Literals(["nozzleMinC", "nozzleMaxC", "bedMinC", "bedMaxC"]),
		limitC: Schema.Int,
	},
) {
	readonly category = "refused"
	readonly retry = "after-fix"

	override get message() {
		const side = this.temperatureC > this.limitC ? "above" : "below"

		return `The filament "${this.key}" has a ${this.setting} of ${this.temperatureC} °C for ${this.settingFor}, which is ${side} its ${this.limit} of ${this.limitC} °C.`
	}
}
