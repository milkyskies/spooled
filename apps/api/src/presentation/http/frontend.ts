import { Effect, Option } from "effect"
import { HttpServerRequest, HttpStaticServer } from "effect/http"

// Read the way a lenient router would, so that no spelling of an API path counts as a page.
const isApiPath = (url: string) => {
	const raw = url.replace(/[?#;].*$/su, "")
	const decoded = Option.liftThrowable(decodeURIComponent)(raw)

	// A path that cannot be decoded names no page either.
	return Option.match(decoded, {
		onNone: () => true,
		onSome: (path) => /^\/(api|mcp)(\/|$)/u.test(path.replace(/\/{2,}/gu, "/").toLowerCase()),
	})
}

// Answers a request for the built frontend: the file at the path, or else index.html so a deep link loads the app. None when the request is not for the frontend, or nothing is built.
export const makeFrontend = (root: string) =>
	Effect.gen(function* () {
		// Browsers check back on every load, so a new build shows up without a hard refresh.
		// A folder gets no index of its own, so a page route that shares a folder's name loads the app without a redirect.
		const files = yield* HttpStaticServer.make({ root, index: undefined, cacheControl: "no-cache" })

		return (request: HttpServerRequest.HttpServerRequest) => {
			const isRead = request.method === "GET" || request.method === "HEAD"

			if (!isRead || isApiPath(request.url)) return Effect.succeedNone

			const index = files.pipe(
				Effect.provideService(
					HttpServerRequest.HttpServerRequest,
					request.modify({ url: "/index.html" }),
				),
			)

			return files.pipe(
				Effect.catch(() => index),
				Effect.map(Option.some),
				Effect.catchReason("HttpServerError", "RouteNotFound", () => Effect.succeedNone),
				Effect.orDie,
			)
		}
	})
