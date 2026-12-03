import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import {
	Command,
	CommandAccepted,
	CommandBusy,
	CommandId,
	CommandNotFound,
	CommandStatus,
	StudioUnavailable,
} from "../../domain/models/command"
import { Health } from "../../domain/models/health"
import {
	HeldPresets,
	PresetComparison,
	PresetNotFound,
	PresetsToCompare,
	SystemPreset,
} from "../../domain/models/preset"

const DriverGroup = HttpApiGroup.make("driver").add(
	HttpApiEndpoint.get("health", "/health", { success: Health }),
	HttpApiEndpoint.post("submitCommand", "/commands", {
		payload: Command,
		success: CommandAccepted.pipe(HttpApiSchema.status(202)),
		error: [
			CommandBusy.pipe(HttpApiSchema.status(409)),
			StudioUnavailable.pipe(HttpApiSchema.status(503)),
		],
	}),
	HttpApiEndpoint.get("getCommand", "/commands/:id", {
		params: { id: CommandId },
		success: CommandStatus,
		error: CommandNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

// Studio's preset folders on the Mac, which spooled reads to build the presets it imports and to find presets it no longer lists.
const PresetsGroup = HttpApiGroup.make("presets").add(
	HttpApiEndpoint.get("heldPresets", "/presets/user", {
		success: HeldPresets,
		error: StudioUnavailable.pipe(HttpApiSchema.status(503)),
	}),
	HttpApiEndpoint.post("comparePresets", "/presets/compare", {
		payload: PresetsToCompare,
		success: PresetComparison,
		error: StudioUnavailable.pipe(HttpApiSchema.status(503)),
	}),
	HttpApiEndpoint.get("systemPreset", "/presets/system", {
		query: { name: Schema.String },
		success: SystemPreset,
		error: [
			PresetNotFound.pipe(HttpApiSchema.status(404)),
			StudioUnavailable.pipe(HttpApiSchema.status(503)),
		],
	}),
)

export class Api extends HttpApi.make("studio-driver").add(DriverGroup).add(PresetsGroup) {}
