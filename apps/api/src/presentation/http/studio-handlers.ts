import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import {
	deleteStudioPresets,
	getPresetBundle,
	getStudioJob,
	importStudioPresets,
	listDriverFailures,
	listStudioPresets,
	setStudioSlot,
} from "../../application/use-case/studio-jobs"
import { getPresetSyncStatus, syncPresetsNow } from "../../application/use-case/sync-studio-presets"
import { Api } from "./api"

export const StudioHandlersLive = HttpApiBuilder.group(Api, "studio", (handlers) =>
	handlers
		.handle("importStudioPresets", () =>
			importStudioPresets.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("deleteStudioPresets", ({ payload }) =>
			deleteStudioPresets(payload.names).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("setStudioSlot", ({ payload }) =>
			setStudioSlot(payload.slot, payload.preset).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getStudioJob", () => getStudioJob)
		.handle("listStudioPresets", () =>
			listStudioPresets.pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("getPresetSyncStatus", () => getPresetSyncStatus)
		.handle("syncPresetsNow", () => syncPresetsNow)
		.handle("listDriverFailures", ({ query }) =>
			listDriverFailures(query.limit ?? 50).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)

export const PresetBundlesHandlersLive = HttpApiBuilder.group(Api, "presetBundles", (handlers) =>
	handlers.handle("getPresetBundle", ({ params, query }) =>
		getPresetBundle({ id: params.id, ...query }).pipe(
			Effect.map((bytes) =>
				HttpServerResponse.uint8Array(bytes, {
					contentType: "application/zip",
					headers: {
						"content-disposition": 'attachment; filename="spooled.bbsflmt"',
						"cache-control": "private, no-cache",
					},
				}),
			),
		),
	),
)
