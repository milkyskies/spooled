import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"
import { listFailures } from "../../application/use-case/failure-log"
import {
	deleteStudioPresets,
	getPresetBundle,
	getStudioJob,
	getStudioSlotWrites,
	importStudioPresets,
	listStudioPresets,
	setStudioSlotFrom,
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
			setStudioSlotFrom(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("listStudioSlotWrites", () => getStudioSlotWrites.pipe(Effect.mapError(httpFailure)))
		.handle("getStudioJob", () => getStudioJob.pipe(Effect.mapError(httpFailure)))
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
