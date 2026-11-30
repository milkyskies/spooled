import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deleteFilamentTest } from "../../application/use-case/delete-filament-test"
import { listFilamentTests } from "../../application/use-case/list-filament-tests"
import { recordFilamentTest } from "../../application/use-case/record-filament-test"
import { updateFilamentTest } from "../../application/use-case/update-filament-test"
import { Api } from "./api"

export const FilamentTestsHandlersLive = HttpApiBuilder.group(Api, "filamentTests", (handlers) =>
	handlers
		.handle("listFilamentTests", ({ query }) =>
			listFilamentTests(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("recordFilamentTest", ({ payload }) =>
			recordFilamentTest(payload).pipe(
				Effect.catchTag(["DbError", "FilamentTestNotFound"], (error) => Effect.die(error)),
			),
		)
		.handle("updateFilamentTest", ({ params, payload }) =>
			updateFilamentTest({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteFilamentTest", ({ params }) =>
			deleteFilamentTest(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
