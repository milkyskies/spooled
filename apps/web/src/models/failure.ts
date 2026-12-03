import { Option, Schema } from "effect"

export const Retry = Schema.Literals(["safe", "after-fix", "never"])
export type Retry = typeof Retry.Type

export const Failure = Schema.Struct({
	kind: Schema.String,
	message: Schema.String,
	retry: Retry,
	fix: Schema.optionalKey(Schema.String),
	detail: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
})
export type Failure = typeof Failure.Type

const decodeFailure = Schema.decodeUnknownOption(Failure)

// An answer that is not a Failure still has to reach the screen, so its status and body become the detail of one.
export const failureOfAnswer = (status: number, body: unknown): Failure =>
	Option.getOrElse(decodeFailure(body), () => ({
		kind: "UnreadableAnswer",
		message: `spooled answered ${status} in a shape this screen cannot read`,
		retry: status >= 500 ? "safe" : "after-fix",
		fix: "Update the web app and spooled to the same version",
		detail: { status, body },
	}))

export const unreachable = (cause: unknown): Failure => ({
	kind: "Unreachable",
	message: "This screen could not reach spooled",
	retry: "safe",
	fix: "Check that the home server is on and this device is on its network",
	detail: { cause: String(cause) },
})

// Only a safe failure is offered again; any other needs someone to fix something first, or must not be repeated at all.
export const canRetry = (failure: Failure) => failure.retry === "safe"

export const detailOf = <A>(
	failure: Failure,
	name: string,
	schema: Schema.Decoder<A>,
): Option.Option<A> => Schema.decodeUnknownOption(schema)(failure.detail?.[name])

const sentence = (text: string) => (/[.!?]$/u.test(text) ? text : `${text}.`)

export const failureText = (failure: Failure): string =>
	[failure.message, failure.fix]
		.filter((part) => part !== undefined)
		.map(sentence)
		.join(" ")
