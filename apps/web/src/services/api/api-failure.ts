import { Option } from "effect"
import { type Failure, failureOfAnswer } from "@/models/failure"

export class ApiKeyRefused extends Error {
	override readonly name = "ApiKeyRefused"

	constructor() {
		super("The API refused the stored key.")
	}
}

export class ApiFailure extends Error {
	override readonly name = "ApiFailure"

	constructor(
		readonly status: number,
		readonly failure: Failure,
	) {
		super(failure.message)
	}
}

export const isFailureOf = (error: unknown, kind: string): error is ApiFailure =>
	error instanceof ApiFailure && error.failure.kind === kind

// A screen shows every error as a Failure. fetch failing is caught in apiFetch, so any other error here is a bug in the screen.
export const failureOfError = (error: unknown): Failure => {
	if (error instanceof ApiFailure) return error.failure

	if (error instanceof ApiKeyRefused) {
		return {
			kind: "KeyRefused",
			message: "spooled refused this device's API key",
			retry: "after-fix",
			fix: "Enter a current key; mise run key:create makes one",
		}
	}

	return {
		kind: "ScreenBug",
		message: "This screen hit a bug",
		retry: "safe",
		fix: "Reload the page; if this stays, the screen needs a fix",
		detail: { cause: String(error) },
	}
}

// A missing row, or an id the API cannot read, means the thing is not there for the screen that asked.
export const absentWhenMissing = <A>(request: Promise<A>): Promise<Option.Option<A>> =>
	request.then(Option.some, (error: unknown) =>
		error instanceof ApiFailure && (error.status === 400 || error.status === 404)
			? Option.none()
			: Promise.reject(error),
	)

// A delete another device already made leaves the thing gone either way.
export const goneWhenMissing = (request: Promise<unknown>): Promise<void> =>
	request.then(
		() => undefined,
		(error: unknown) =>
			error instanceof ApiFailure && error.status === 404 ? undefined : Promise.reject(error),
	)

export const isRefusedPicture = (error: unknown, why: "too-large" | "wrong-type"): boolean =>
	error instanceof ApiFailure && error.status === (why === "too-large" ? 413 : 415)

export const isConflict = (error: unknown): error is ApiFailure =>
	error instanceof ApiFailure && error.status === 409

// An answer of the wrong shape for its request is shown like any other unreadable answer.
export const unreadableAnswer = (body: unknown): Promise<never> =>
	Promise.reject(new ApiFailure(200, failureOfAnswer(200, body)))
