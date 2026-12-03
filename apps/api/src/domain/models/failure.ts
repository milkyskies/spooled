import { Cause, Option, Predicate, Schema } from "effect"

export const Retry = Schema.Literals(["safe", "after-fix", "never"]).annotate({
	description:
		"safe: sending the request again cannot double its effect. after-fix: it fails again until someone does what fix says. never: do not send it again, such as a print send that may already have reached the printer.",
})
export type Retry = typeof Retry.Type

export const FailureDetail = Schema.Record(Schema.String, Schema.Unknown).annotate({
	description:
		"Named facts behind the failure, such as the slug that matched no design, the stock that ran short, or the paths of the Studio driver's screenshot.",
})
export type FailureDetail = typeof FailureDetail.Type

// Every way a request, a tool call or a background job of spooled ends badly, in the one shape HTTP, MCP, the failure log and the web app share.
export const Failure = Schema.Struct({
	kind: Schema.String.annotate({
		description: "Which failure this is, such as DesignNotFound or DriverUnreachable.",
	}),
	message: Schema.String.annotate({ description: "What happened, in words for the owner." }),
	retry: Retry,
	fix: Schema.optionalKey(Schema.String).annotate({
		description: "What the owner or an assistant should do before trying again.",
	}),
	detail: Schema.optionalKey(FailureDetail),
}).annotate({ identifier: "Failure" })
export type Failure = typeof Failure.Type

// What kind of trouble a failure is, which picks its HTTP status and whether the failure log keeps it.
export const FailureCategory = Schema.Literals([
	"invalid",
	"forbidden",
	"missing",
	"conflict",
	"tooLarge",
	"unsupported",
	"refused",
	"broken",
	"upstream",
	"unavailable",
])
export type FailureCategory = typeof FailureCategory.Type

// Every error that can end a request carries this, so turning it into a Failure needs no list of kinds and a new error without it does not compile at the boundary.
export interface Failing {
	readonly _tag: string
	// An error that only carries a failure from elsewhere, such as the Studio driver's, names that failure's kind instead of its own tag.
	readonly kind?: string
	readonly message: string
	readonly category: FailureCategory
	readonly retry: Retry
	readonly fix?: string | undefined
	readonly detail?: FailureDetail | undefined
}

// Every error class here is built from plain fields, so its codec asks for no services.
const isErrorClassSchema = (value: unknown): value is Schema.Codec<unknown, unknown> =>
	Schema.isSchema(value)

// A schema class's own fields are the detail, encoded as JSON would carry them, so a date or an Option reads the same over HTTP and MCP.
const fieldsOf = (error: Failing): FailureDetail | undefined => {
	const schema = error.constructor

	if (!isErrorClassSchema(schema)) return undefined

	const encoded = Schema.encodeUnknownOption(Schema.toCodecJson(schema))(error)

	if (Option.isNone(encoded) || !Predicate.isReadonlyObject(encoded.value)) return undefined

	const fields = Object.fromEntries(Object.entries(encoded.value).filter(([key]) => key !== "_tag"))

	return Object.keys(fields).length === 0 ? undefined : fields
}

export const failureOf = (error: Failing): Failure => {
	const detail = error.detail ?? fieldsOf(error)

	return {
		kind: error.kind ?? error._tag,
		message: error.message,
		retry: error.retry,
		...(error.fix === undefined ? {} : { fix: error.fix }),
		...(detail === undefined ? {} : { detail }),
	}
}

// The failure log keeps what someone has to look at later; a wrong id or a refused change is answered at once and fixed by whoever sent it.
export const needsLooking = (category: FailureCategory): boolean =>
	category === "broken" || category === "upstream" || category === "unavailable"

// A defect is a bug in spooled's code, so the same request fails the same way until the code changes.
export const bugFailure = (cause: Cause.Cause<unknown>): Failure => ({
	kind: "Bug",
	message: "spooled hit a bug and could not finish",
	retry: "after-fix",
	fix: "The failure log has the details; spooled's code needs a fix",
	detail: { cause: Cause.pretty(cause) },
})

// A failure the code named is described by its error; anything else that ended the work is a bug.
export const failureOfCause = <E extends Failing>(cause: Cause.Cause<E>): Failure => {
	const found = Cause.findErrorOption(cause)

	return Option.isSome(found) && !Cause.hasDies(cause) ? failureOf(found.value) : bugFailure(cause)
}

const isFailureCategory = Schema.is(FailureCategory)
const isRetry = Schema.is(Retry)

// Background work runs code whose errors are not all typed, so a failure there is recognised by its shape.
const isFailing = (error: unknown): error is Failing =>
	Predicate.hasProperty(error, "_tag") &&
	Predicate.isString(error._tag) &&
	Predicate.hasProperty(error, "message") &&
	Predicate.isString(error.message) &&
	Predicate.hasProperty(error, "category") &&
	isFailureCategory(error.category) &&
	Predicate.hasProperty(error, "retry") &&
	isRetry(error.retry)

// An error that does not say its category and retry is a gap in spooled's code, so its fix is to name it.
const unnamedFailure = (error: unknown, cause: Cause.Cause<unknown>): Failure => ({
	kind: Predicate.hasProperty(error, "_tag") && Predicate.isString(error._tag) ? error._tag : "Bug",
	message:
		Predicate.hasProperty(error, "message") &&
		Predicate.isString(error.message) &&
		error.message !== ""
			? error.message
			: "spooled hit an error it does not name",
	retry: "after-fix",
	fix: "spooled's code should give this error a category, a retry and a fix",
	detail: { cause: Cause.pretty(cause) },
})

export const failureOfAnyCause = (cause: Cause.Cause<unknown>): Failure => {
	const found = Cause.findErrorOption(cause)

	if (Option.isNone(found) || Cause.hasDies(cause)) return bugFailure(cause)

	return isFailing(found.value) ? failureOf(found.value) : unnamedFailure(found.value, cause)
}
