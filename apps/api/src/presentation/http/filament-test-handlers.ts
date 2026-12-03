import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deleteFilamentTest } from "../../application/use-case/delete-filament-test"
import { listFilamentTests } from "../../application/use-case/list-filament-tests"
import { recordFilamentTest } from "../../application/use-case/record-filament-test"
import { updateFilamentTest } from "../../application/use-case/update-filament-test"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const FilamentTestsHandlersLive = HttpApiBuilder.group(Api, "filamentTests", (handlers) =>
	handlers
		.handle("listFilamentTests", ({ query }) =>
			listFilamentTests(query).pipe(Effect.mapError(httpFailure)),
		)
		.handle("recordFilamentTest", ({ payload }) =>
			recordFilamentTest(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateFilamentTest", ({ params, payload }) =>
			updateFilamentTest({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("deleteFilamentTest", ({ params }) =>
			deleteFilamentTest(params).pipe(Effect.mapError(httpFailure)),
		),
)
