import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { checkStudio } from "../../application/use-case/check-studio"
import { comparePresets, heldPresets, systemPreset } from "../../application/use-case/presets"
import { getCommand, submitCommand } from "../../application/use-case/submit-command"
import { StudioUnavailable } from "../../domain/models/command"
import { type FileUnavailable, toFailure } from "../../domain/models/failure"
import { Api } from "./api"

export const DriverHandlersLive = HttpApiBuilder.group(Api, "driver", (handlers) =>
	handlers
		.handle("health", () => checkStudio.pipe(Effect.orDie))
		.handle("submitCommand", ({ payload }) => submitCommand(payload))
		.handle("getCommand", ({ params }) => getCommand(params.id)),
)

const unreadable = (error: FileUnavailable) => new StudioUnavailable({ error: toFailure(error) })

export const PresetsHandlersLive = HttpApiBuilder.group(Api, "presets", (handlers) =>
	handlers
		.handle("heldPresets", () => heldPresets.pipe(Effect.mapError(unreadable)))
		.handle("comparePresets", ({ payload }) =>
			comparePresets(payload).pipe(Effect.mapError(unreadable)),
		)
		.handle("systemPreset", ({ query }) =>
			systemPreset(query.name).pipe(
				Effect.catchTag("FileUnavailable", (error) => Effect.fail(unreadable(error))),
			),
		),
)
