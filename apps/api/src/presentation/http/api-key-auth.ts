import { Effect, Option, Redacted } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { authenticateApiKey } from "../../application/use-case/authenticate-api-key"
import type { ApiKeyRepository } from "../../domain/repositories/api-key-repository"
import { CurrentActor } from "../../domain/services/current-actor"
import { makeFrontend } from "./frontend"

// Apart from these and the frontend's pages, every path needs a key, including ones added later. The raw path has to match exactly, so an unusual spelling of an API path is refused.
const openPaths: ReadonlySet<string> = new Set(["/api/health", "/api/openapi.json", "/api/docs"])

// A file for the Studio driver carries its own signature, which its handler checks.
const signedPath =
	/^\/api\/(print-files\/[0-9a-f-]+|preset-bundles\/[0-9a-f-]+\/spooled\.bbsflmt)$/u

const isOpen = (request: HttpServerRequest.HttpServerRequest) => {
	const path = request.url.replace(/\?.*$/su, "")

	return request.method === "GET" && (openPaths.has(path) || signedPath.test(path))
}

const bearerKey = (request: HttpServerRequest.HttpServerRequest) =>
	Option.fromNullishOr(request.headers.authorization?.match(/^Bearer +(\S+)$/iu)?.[1]).pipe(
		Option.map((key) => Redacted.make(key)),
	)

const unauthorized = HttpServerResponse.empty({
	status: 401,
	headers: { "www-authenticate": "Bearer" },
})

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
						Effect.catchTag("DbError", (error) => Effect.die(error)),
						Effect.provide(services),
					)

					if (Option.isNone(apiKey)) return unauthorized

					const { name } = apiKey.value

					// Scoped to the whole request, so the server's access log line carries the name too.
					yield* Effect.annotateLogsScoped({ actor: name })

					return yield* Effect.provideService(httpEffect, CurrentActor, { name })
				})
		}),
		{ global: true },
	)
