import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { listFailures } from "../../application/use-case/failure-log"
import {
	deleteStudioPresets,
	getPresetBundle,
	getStudioJob,
	importStudioPresets,
	listStudioPresets,
	setStudioSlot,
} from "../../application/use-case/studio-jobs"
import { getPresetSyncStatus, syncPresetsNow } from "../../application/use-case/sync-studio-presets"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const StudioHandlersLive = HttpApiBuilder.group(Api, "studio", (handlers) =>
	handlers
		.handle("importStudioPresets", () => importStudioPresets.pipe(Effect.mapError(httpFailure)))
		.handle("deleteStudioPresets", ({ payload }) =>
			deleteStudioPresets(payload.names).pipe(Effect.mapError(httpFailure)),
		)
		.handle("setStudioSlot", ({ payload }) =>
			setStudioSlot(payload.slot, payload.preset).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getStudioJob", () => getStudioJob)
		.handle("listStudioPresets", () => listStudioPresets.pipe(Effect.mapError(httpFailure)))
		.handle("getPresetSyncStatus", () => getPresetSyncStatus)
		.handle("syncPresetsNow", () => syncPresetsNow)
		.handle("listFailures", ({ query }) =>
			listFailures(query.limit ?? 50).pipe(Effect.mapError(httpFailure)),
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
			Effect.mapError(httpFailure),
		),
	),
)
