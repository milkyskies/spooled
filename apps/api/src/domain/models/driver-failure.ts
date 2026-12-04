import { Data, Schema } from "effect"
import { Failure, type FailureCategory, type Retry } from "./failure"

// The driver's kinds, and the ones only spooled reports: DriverUnreachable, SlotsDiffer, the four ways the printer's report can disagree with a slot Studio set, and ServerRestarted for a command a restart of spooled left unconfirmed.
export const DriverFailureKind = Schema.Literals([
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
	"SlotUnchanged",
	"SlotWrongFilament",
	"SlotColourLost",
	"SlotTemperaturesDiffer",
	"ServerRestarted",
])
export type DriverFailureKind = typeof DriverFailureKind.Type

export const DriverFailureDetail = Schema.Record(Schema.String, Schema.String)
export type DriverFailureDetail = typeof DriverFailureDetail.Type

// What went wrong with a command through Bambu Studio: a Failure whose kind is one of the driver's, in the shape the Studio driver answers with and spooled passes on unchanged.
export const DriverFailure = Schema.Struct({
	...Failure.fields,
	kind: DriverFailureKind,
	detail: Schema.optionalKey(DriverFailureDetail).annotate({
		description:
			"Named facts behind the failure: a dialog's text, ticked preset lists, cua-driver's output, or the paths on the Studio Mac of the screenshot and accessibility tree saved when it failed.",
	}),
}).annotate({ identifier: "DriverFailure" })
export type DriverFailure = typeof DriverFailure.Type

export const categoryOf = (kind: DriverFailureKind): FailureCategory => {
	switch (kind) {
		case "BadRequest":
			return "invalid"
		case "SlotsDiffer":
			return "conflict"
		case "StudioMissing":
		case "Busy":
		case "DialogOpen":
		case "DriverUnreachable":
		case "PermissionMissing":
		case "ServerRestarted":
			return "unavailable"
		case "NotConfirmed":
		case "PrinterRefused":
		case "SlotUnchanged":
		case "SlotWrongFilament":
		case "SlotColourLost":
		case "SlotTemperaturesDiffer":
		case "FileUnavailable":
			return "upstream"
		case "ControlMissing":
		case "SelectionMismatch":
		case "DriverCrashed":
			return "broken"
		default: {
			const _exhaustive: never = kind
			return _exhaustive
		}
	}
}

// A driver command that failed. Every way a driver command ends badly is carried in this one error.
export class DriverFailed extends Data.TaggedError("DriverFailed")<{
	readonly failure: DriverFailure
}> {
	get kind() {
		return this.failure.kind
	}

	override get message() {
		return this.failure.message
	}

	get category(): FailureCategory {
		return categoryOf(this.failure.kind)
	}

	get retry(): Retry {
		return this.failure.retry
	}

	get fix() {
		return this.failure.fix
	}

	get detail() {
		return this.failure.detail
	}
}

const failed = (failure: DriverFailure) => new DriverFailed({ failure })

export const driverUnreachable = (cause: string) =>
	failed({
		kind: "DriverUnreachable",
		message: "The Studio driver is not reachable",
		retry: "safe",
		fix: "Check that the machine that runs the Studio driver is up and the driver runs on it",
		detail: { cause },
	})

export const driverCrashed = (message: string, detail: DriverFailureDetail) =>
	failed({
		kind: "DriverCrashed",
		message,
		retry: "never",
		fix: "The Studio driver answered in a way spooled cannot read; its code or spooled's needs a fix",
		detail,
	})

export const notConfirmed = (message: string, retry: Retry, fix: string) =>
	failed({ kind: "NotConfirmed", message, retry, fix })

// The printer may still have done what was asked, so the fix asks the owner to look before sending it again.
export const serverRestarted = ({
	retry,
	fix,
}: Pick<DriverFailure, "retry" | "fix">): DriverFailure => ({
	kind: "ServerRestarted",
	message: "spooled restarted before the printer confirmed this",
	retry,
	...(fix === undefined ? {} : { fix }),
})
