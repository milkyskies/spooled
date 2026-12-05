import { Effect, Option, Redacted, Result } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { authenticateApiKey } from "../../application/use-case/authenticate-api-key"
import { type Failure, failureOf } from "../../domain/models/failure"
import type { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import type { DbError } from "../../domain/repositories/db-error"
import { CurrentActor } from "../../domain/services/current-actor"
import { makeFrontend } from "./frontend"

// Apart from these and the frontend's pages, every path needs a key, including ones added later. The raw path has to match exactly, so an unusual spelling of an API path is refused.
const openPaths: ReadonlySet<string> = new Set(["/api/health", "/api/openapi.json", "/api/docs"])

// A file for the Studio driver carries its own signature, which its handler checks.
const signedPath =
	/^\/api\/(print-files\/[0-9a-f-]+(\/[\w.-]+\.3mf)?|preset-bundles\/[0-9a-f-]+\/spooled\.bbsflmt)$/u

const isOpen = (request: HttpServerRequest.HttpServerRequest) => {
	const path = request.url.replace(/\?.*$/su, "")

	return request.method === "GET" && (openPaths.has(path) || signedPath.test(path))
}

const bearerKey = (request: HttpServerRequest.HttpServerRequest) =>
	Option.fromNullishOr(request.headers.authorization?.match(/^Bearer +(\S+)$/iu)?.[1]).pipe(
		Option.map((key) => Redacted.make(key)),
	)

const keyRefused: Failure = {
	kind: "KeyRefused",
	message: "The request has no API key, or its key is revoked or unknown",
	retry: "after-fix",
	fix: "Send a current key as Authorization: Bearer <key>; mise run key:create makes one",
}

const unauthorized = HttpServerResponse.jsonUnsafe(keyRefused, {
	status: 401,
	headers: { "www-authenticate": "Bearer" },
})

const keyUnchecked = (error: DbError) =>
	HttpServerResponse.jsonUnsafe(failureOf(error), { status: 503 })

export const apiKeyAuthLive = (frontendRoot: string) =>
	HttpRouter.middleware(
		Effect.gen(function* () {
			const services = yield* Effect.context<ApiKeyRepository>()
			const frontend = yield* makeFrontend(frontendRoot)

			return (httpEffect) =>
				Effect.gen(function* () {
					const request = yield* HttpServerRequest.HttpServerRequest

					if (isOpen(request)) return yield* httpEffect

					// A page is answered here and never reaches the router, so no request without a key can reach a route.
					const page = yield* frontend(request)

					if (Option.isSome(page)) return page.value

					const key = bearerKey(request)

					if (Option.isNone(key)) return unauthorized

					const apiKey = yield* authenticateApiKey(key.value).pipe(
						Effect.map(Result.succeed),
						Effect.catchTag("DbError", (error) => Effect.succeed(Result.fail(error))),
						Effect.provide(services),
					)

					if (Result.isFailure(apiKey)) return keyUnchecked(apiKey.failure)
					if (Option.isNone(apiKey.success)) return unauthorized

					const { name } = apiKey.success.value

					// Scoped to the whole request, so the server's access log line carries the name too.
					yield* Effect.annotateLogsScoped({ actor: name })

					return yield* Effect.provideService(httpEffect, CurrentActor, { name })
				})
		}),
		{ global: true },
	)
