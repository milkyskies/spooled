import { timingSafeEqual } from "node:crypto"
import { Effect, Redacted } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

const unauthorized = HttpServerResponse.empty({
	status: 401,
	headers: { "www-authenticate": "Bearer" },
})

// Compares in constant time, so the answer's timing does not reveal how much of a guessed token was right.
const sameToken = (given: string, token: Redacted.Redacted<string>) => {
	const expected = Buffer.from(Redacted.value(token))
	const actual = Buffer.from(given)

	return actual.length === expected.length && timingSafeEqual(actual, expected)
}

// Every path needs the token, including any added later.
export const tokenAuthLive = (token: Redacted.Redacted<string>) =>
	HttpRouter.middleware(
		Effect.succeed((httpEffect) =>
			Effect.gen(function* () {
				const request = yield* HttpServerRequest.HttpServerRequest
				const given = request.headers.authorization?.match(/^Bearer +(\S+)$/iu)?.[1]

				if (given === undefined || !sameToken(given, token)) return unauthorized

				return yield* httpEffect
			}),
		),
		{ global: true },
	)
