import { Data, Schema } from "effect"

// safe: repeating the command cannot double its effect. after-fix: the same command fails again until the owner or an agent does what fix says. never: repeating it is wrong or useless, such as a send that may already have reached the printer.
export const Retry = Schema.Literals(["safe", "after-fix", "never"])
export type Retry = typeof Retry.Type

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
])
export type FailureKind = typeof FailureKind.Type

// Named facts behind a failure, such as the dialog's text, the ticked presets, cua-driver's output, or the paths of the screenshot and accessibility tree saved when it happened.
export const FailureDetail = Schema.Record(Schema.String, Schema.String)
export type FailureDetail = typeof FailureDetail.Type

// What a failed command says on the wire: what happened, whether to repeat it, and what to fix first.
export const Failure = Schema.Struct({
	kind: FailureKind,
	message: Schema.String,
	retry: Retry,
	fix: Schema.optionalKey(Schema.String),
	detail: Schema.optionalKey(FailureDetail),
})
export type Failure = typeof Failure.Type

type Fields = {
	readonly message: string
	readonly retry: Retry
	readonly fix?: string | undefined
	readonly detail?: FailureDetail | undefined
}

// Bambu Studio is not running, has no main window, or hides it where the driver cannot see it.
export class StudioMissing extends Data.TaggedError("StudioMissing")<Fields> {}

// Another command holds Studio.
export class Busy extends Data.TaggedError("Busy")<Fields> {}

// Studio shows a dialog the driver did not open, or one it cannot answer. detail carries the dialog's text.
export class DialogOpen extends Data.TaggedError("DialogOpen")<Fields> {}

// A control the driver looks for is not where the driver expects it. Studio may have changed, or the driver's way of finding the control is wrong, and only the evidence of the failed command tells which.
export class ControlMissing extends Data.TaggedError("ControlMissing")<Fields> {}

// Studio's preset manager ticked other presets than the command named.
export class SelectionMismatch extends Data.TaggedError("SelectionMismatch")<Fields> {}

// The driver pressed what it should, but Studio never showed the result in time.
export class NotConfirmed extends Data.TaggedError("NotConfirmed")<Fields> {}

// Studio or the printer answered no, such as a busy printer, a greyed out button or a warning before printing.
export class PrinterRefused extends Data.TaggedError("PrinterRefused")<Fields> {}

// The command cannot work as asked, such as a plate that is not the file's first sliced plate or a prepared print that is gone.
export class BadRequest extends Data.TaggedError("BadRequest")<Fields> {}

// The file the command names could not be downloaded or read.
export class FileUnavailable extends Data.TaggedError("FileUnavailable")<Fields> {}

// cua-driver failed, or the driver itself hit a bug. detail carries the output or the defect.
export class DriverCrashed extends Data.TaggedError("DriverCrashed")<Fields> {}

// macOS refused the driver a privacy permission, such as Accessibility or Screen Recording, that only the owner can grant in System Settings.
export class PermissionMissing extends Data.TaggedError("PermissionMissing")<Fields> {}

export type CommandError =
	| StudioMissing
	| Busy
	| DialogOpen
	| ControlMissing
	| SelectionMismatch
	| NotConfirmed
	| PrinterRefused
	| BadRequest
	| FileUnavailable
	| DriverCrashed
	| PermissionMissing

const kindOf = (error: CommandError): FailureKind => {
	switch (error._tag) {
		case "StudioMissing":
		case "Busy":
		case "DialogOpen":
		case "ControlMissing":
		case "SelectionMismatch":
		case "NotConfirmed":
		case "PrinterRefused":
		case "BadRequest":
		case "FileUnavailable":
		case "DriverCrashed":
		case "PermissionMissing":
			return error._tag
		default: {
			const _exhaustive: never = error

			return _exhaustive
		}
	}
}

export const toFailure = (error: CommandError): Failure => ({
	kind: kindOf(error),
	message: error.message,
	retry: error.retry,
	...(error.fix === undefined ? {} : { fix: error.fix }),
	...(error.detail === undefined || Object.keys(error.detail).length === 0
		? {}
		: { detail: error.detail }),
})

// The fix comes from the caller, or from StudioBackend.startStudioFix when the caller has nothing more precise.
export const studioMissing = (message: string, fix: string) =>
	new StudioMissing({ message, retry: "after-fix", fix })

export const busy = () =>
	new Busy({
		message: "Another command is still running in Studio",
		retry: "safe",
		fix: "Wait a few seconds and send the command again",
	})

export const checkBusy = () =>
	new Busy({
		message: "A command is driving Studio, so the self-check did not look",
		retry: "safe",
		fix: "Ask for health again once the command has finished",
	})

export const dialogOpen = (message: string, dialogText: string, fix?: string) =>
	new DialogOpen({
		message,
		retry: "after-fix",
		fix: fix ?? "Answer or close the dialog in Studio, then send the command again",
		detail: dialogText === "" ? {} : { dialog: dialogText },
	})

export const controlMissing = (message: string, detail: FailureDetail = {}) =>
	new ControlMissing({
		message,
		retry: "never",
		fix: "Send the evidence folder named in this failure to the Studio driver's maintainer, and run the driver's self-check with pnpm self-check",
		detail,
	})

// The window never ticked exactly the named presets, so nothing was deleted. The same command ticks the same rows again until someone looks at the window.
export const selectionMismatch = (message: string, detail: FailureDetail) =>
	new SelectionMismatch({
		message,
		retry: "after-fix",
		fix: "Open File > Batch Preset Management in Studio and check the Filament presets tab lists the names",
		detail,
	})

export const notConfirmed = (message: string, detail: FailureDetail = {}) =>
	new NotConfirmed({
		message,
		retry: "safe",
		fix: "Look at Studio's window to see what it did",
		detail,
	})

export const printerRefused = (message: string, fix: string, detail: FailureDetail = {}) =>
	new PrinterRefused({ message, retry: "after-fix", fix, detail })

export const badRequest = (message: string, fix: string) =>
	new BadRequest({ message, retry: "after-fix", fix })

export const fileUnavailable = (message: string) =>
	new FileUnavailable({
		message,
		retry: "safe",
		fix: "Check that the machine that runs the driver reaches spooled's address, then send the command again",
	})

export const driverCrashed = (message: string, detail: FailureDetail) =>
	new DriverCrashed({
		message,
		retry: "never",
		fix: "Read the Studio driver's log and the saved evidence; the driver or cua-driver needs a fix",
		detail,
	})

export const permissionMissing = (message: string, fix: string, detail: FailureDetail = {}) =>
	new PermissionMissing({ message, retry: "after-fix", fix, detail })
