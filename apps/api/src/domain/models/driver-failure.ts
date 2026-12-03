import { Data, Schema } from "effect"

export const Retry = Schema.Literals(["safe", "after-fix", "never"]).annotate({
	description:
		"safe: sending the command again cannot double its effect. after-fix: it fails again until someone does what fix says. never: do not send it again, such as a print send that may already have reached the printer.",
})
export type Retry = typeof Retry.Type

// The driver's kinds, and DriverUnreachable and SlotsDiffer, which only spooled reports.
export const FailureKind = Schema.Literals([
	"StudioMissing",
	"Busy",
	"DialogOpen",
	"ControlMissing",
	"SelectionMismatch",
	"NotConfirmed",
	"PrinterRefused",
	"BadRequest",
	"FileUnavailable",
	"DriverCrashed",
	"PermissionMissing",
	"DriverUnreachable",
	"SlotsDiffer",
])
export type FailureKind = typeof FailureKind.Type

export const FailureDetail = Schema.Record(Schema.String, Schema.String)
export type FailureDetail = typeof FailureDetail.Type

// What went wrong with a command through Bambu Studio, in the shape the Studio driver answers with and spooled passes on unchanged.
export const DriverFailure = Schema.Struct({
	kind: FailureKind,
	message: Schema.String.annotate({ description: "What happened, in words for the owner." }),
	retry: Retry,
	fix: Schema.optionalKey(Schema.String).annotate({
		description: "What the owner or an assistant should do before trying again.",
	}),
	detail: Schema.optionalKey(FailureDetail).annotate({
		description:
			"Named facts behind the failure: a dialog's text, ticked preset lists, cua-driver's output, or the paths on the Studio Mac of the screenshot and accessibility tree saved when it failed.",
	}),
}).annotate({ identifier: "DriverFailure" })
export type DriverFailure = typeof DriverFailure.Type

// A driver command that failed. Every way a driver command ends badly is carried in this one error.
export class DriverFailed extends Data.TaggedError("DriverFailed")<{
	readonly failure: DriverFailure
}> {
	override get message() {
		return this.failure.message
	}
}

const failed = (failure: DriverFailure) => new DriverFailed({ failure })

export const driverUnreachable = (cause: string) =>
	failed({
		kind: "DriverUnreachable",
		message: "The Mac with Bambu Studio is not reachable",
		retry: "safe",
		fix: "Check that the Mac is awake and the Studio driver runs on it",
		detail: { cause },
	})

export const driverCrashed = (message: string, detail: FailureDetail) =>
	failed({
		kind: "DriverCrashed",
		message,
		retry: "never",
		fix: "The Studio driver answered in a way spooled cannot read; its code or spooled's needs a fix",
		detail,
	})

export const notConfirmed = (message: string, retry: Retry, fix: string) =>
	failed({ kind: "NotConfirmed", message, retry, fix })
