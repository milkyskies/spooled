import { Cause, Effect, Layer, Option, Schema, type Types } from "effect"
import { HttpServerRequest } from "effect/http"
import {
	type HttpApiEndpoint,
	HttpApiError,
	HttpApiMiddleware,
	HttpApiSchema,
} from "effect/http-api"
import {
	bugFailure,
	type Failing,
	Failure,
	type FailureCategory,
	failureOf,
} from "../../domain/models/failure"
import { FailureLog } from "../../domain/services/failure-log"

// Every category has its own class, because HttpApi picks a response's status by which declared error schema the failure is an instance of. The body is the same Failure for all of them.
export class InvalidFailure extends Schema.Error<InvalidFailure>("InvalidFailure")(
	Failure.fields,
) {}
export class ForbiddenFailure extends Schema.Error<ForbiddenFailure>("ForbiddenFailure")(
	Failure.fields,
) {}
export class MissingFailure extends Schema.Error<MissingFailure>("MissingFailure")(
	Failure.fields,
) {}
export class ConflictFailure extends Schema.Error<ConflictFailure>("ConflictFailure")(
	Failure.fields,
) {}
export class TooLargeFailure extends Schema.Error<TooLargeFailure>("TooLargeFailure")(
	Failure.fields,
) {}
export class UnsupportedFailure extends Schema.Error<UnsupportedFailure>("UnsupportedFailure")(
	Failure.fields,
) {}
export class RefusedFailure extends Schema.Error<RefusedFailure>("RefusedFailure")(
	Failure.fields,
) {}
export class BrokenFailure extends Schema.Error<BrokenFailure>("BrokenFailure")(Failure.fields) {}
export class UpstreamFailure extends Schema.Error<UpstreamFailure>("UpstreamFailure")(
	Failure.fields,
) {}
export class UnavailableFailure extends Schema.Error<UnavailableFailure>("UnavailableFailure")(
	Failure.fields,
) {}

export const statusOf: Record<FailureCategory, number> = {
	invalid: 400,
	forbidden: 403,
	missing: 404,
	conflict: 409,
	tooLarge: 413,
	unsupported: 415,
	refused: 422,
	broken: 500,
	upstream: 502,
	unavailable: 503,
}

export type HttpFailure =
	| InvalidFailure
	| ForbiddenFailure
	| MissingFailure
	| ConflictFailure
	| TooLargeFailure
	| UnsupportedFailure
	| RefusedFailure
	| BrokenFailure
	| UpstreamFailure
	| UnavailableFailure

const responseOf = (category: FailureCategory, failure: Failure): HttpFailure => {
	switch (category) {
		case "invalid":
			return new InvalidFailure(failure)
		case "forbidden":
			return new ForbiddenFailure(failure)
		case "missing":
			return new MissingFailure(failure)
		case "conflict":
			return new ConflictFailure(failure)
		case "tooLarge":
			return new TooLargeFailure(failure)
		case "unsupported":
			return new UnsupportedFailure(failure)
		case "refused":
			return new RefusedFailure(failure)
		case "broken":
			return new BrokenFailure(failure)
		case "upstream":
			return new UpstreamFailure(failure)
		case "unavailable":
			return new UnavailableFailure(failure)
		default: {
			const _exhaustive: never = category
			return _exhaustive
		}
	}
}

// Every handler ends with this, so an error that does not carry a category, a retry and a message does not compile there.
export const httpFailure = (error: Failing): HttpFailure =>
	responseOf(error.category, failureOf(error))

const failsLater = (failure: HttpFailure) =>
	failure instanceof BrokenFailure ||
	failure instanceof UpstreamFailure ||
	failure instanceof UnavailableFailure

const isHttpFailure = (error: unknown): error is HttpFailure =>
	error instanceof BrokenFailure ||
	error instanceof UpstreamFailure ||
	error instanceof UnavailableFailure ||
	error instanceof InvalidFailure ||
	error instanceof ForbiddenFailure ||
	error instanceof MissingFailure ||
	error instanceof ConflictFailure ||
	error instanceof TooLargeFailure ||
	error instanceof UnsupportedFailure ||
	error instanceof RefusedFailure

const badRequest = (error: HttpApiError.HttpApiSchemaError) =>
	new InvalidFailure({
		kind: "BadRequest",
		message: `The request's ${error.kind.toLowerCase()} is not what this endpoint takes`,
		retry: "after-fix",
		fix: "Send the fields the API documentation at /api/docs lists",
		detail: { part: error.kind, issue: error.cause.message },
	})

const payloadTooLarge = new TooLargeFailure({
	kind: "PayloadTooLarge",
	message: "The request's body is larger than this endpoint takes",
	retry: "after-fix",
	fix: "Send a smaller file",
})

export class FailureResponses extends HttpApiMiddleware.Service<FailureResponses>()(
	"FailureResponses",
	{
		error: [
			InvalidFailure.pipe(HttpApiSchema.status(statusOf.invalid)),
			ForbiddenFailure.pipe(HttpApiSchema.status(statusOf.forbidden)),
			MissingFailure.pipe(HttpApiSchema.status(statusOf.missing)),
			ConflictFailure.pipe(HttpApiSchema.status(statusOf.conflict)),
			TooLargeFailure.pipe(HttpApiSchema.status(statusOf.tooLarge)),
			UnsupportedFailure.pipe(HttpApiSchema.status(statusOf.unsupported)),
			RefusedFailure.pipe(HttpApiSchema.status(statusOf.refused)),
			BrokenFailure.pipe(HttpApiSchema.status(statusOf.broken)),
			UpstreamFailure.pipe(HttpApiSchema.status(statusOf.upstream)),
			UnavailableFailure.pipe(HttpApiSchema.status(statusOf.unavailable)),
		],
	},
) {}

// A query string can carry a file link's signature, so only the path is kept.
const requestContext = (endpoint: HttpApiEndpoint.Top) =>
	HttpServerRequest.HttpServerRequest.useSync((request) => ({
		endpoint: endpoint.identifier,
		method: request.method,
		path: request.url.replace(/\?.*$/su, ""),
	}))

// Turns a request that could not be read, a defect and every failure someone should look at into a Failure answer, and keeps the last two in the failure log.
export const FailureResponsesLive = Layer.effect(
	FailureResponses,
	Effect.gen(function* () {
		const log = yield* FailureLog

		const keep = (endpoint: HttpApiEndpoint.Top, { kind, message, retry, fix, detail }: Failure) =>
			requestContext(endpoint).pipe(
				Effect.flatMap((context) =>
					log.record({
						source: "http",
						context,
						failure: {
							kind,
							message,
							retry,
							...(fix === undefined ? {} : { fix }),
							...(detail === undefined ? {} : { detail }),
						},
					}),
				),
			)

		return (httpEffect, { endpoint }) =>
			httpEffect.pipe(
				Effect.catchCause(
					(
						cause,
					): Effect.Effect<
						never,
						HttpFailure | Types.unhandled,
						HttpServerRequest.HttpServerRequest
					> => {
						if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause)

						const found = Cause.findErrorOption(cause)

						if (Option.isSome(found) && !Cause.hasDies(cause)) {
							const error = found.value

							if (HttpApiError.HttpApiSchemaError.is(error)) return Effect.fail(badRequest(error))
							if (HttpApiError.HttpApiPayloadTooLarge.is(error)) return Effect.fail(payloadTooLarge)

							if (isHttpFailure(error)) {
								return failsLater(error)
									? keep(endpoint, error).pipe(Effect.andThen(Effect.fail(error)))
									: Effect.fail(error)
							}
						}

						const bug = new BrokenFailure(bugFailure(cause))

						return keep(endpoint, bug).pipe(Effect.andThen(Effect.fail(bug)))
					},
				),
			)
	}),
)
