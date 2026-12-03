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

export class Api extends HttpApi.make("studio-driver").add(DriverGroup) {}
