import { Schema } from "effect"
import { AlertId } from "./alert-id"
import { AlertPhoneId } from "./alert-phone"
import { AmsUnitName } from "./ams-unit"
import { PrintOutcome } from "./print-job"
import { PrintJobId } from "./print-job-id"

// What an alert shows on a phone and in the list, and the page a tap opens.
export const AlertMessage = Schema.Struct({
	title: Schema.String,
	body: Schema.String,
	path: Schema.String,
})
export type AlertMessage = typeof AlertMessage.Type

const plate = Schema.OptionFromNullOr(Schema.String)

// The facts an alert is about. Nothing here may name the printer's address, serial number, access code or a customer.
export const AlertSubject = Schema.TaggedUnion({
	PrintEnded: {
		plate,
		outcome: PrintOutcome,
		minutes: Schema.OptionFromNullOr(Schema.Int),
		progressPercent: Schema.OptionFromNullOr(Schema.Finite),
		// True when nobody saw the moment the print ended.
		reportedLate: Schema.Boolean,
		// None until the print has been recorded as a job.
		recorded: Schema.OptionFromNullOr(
			Schema.Struct({
				printJobId: PrintJobId,
				grams: Schema.OptionFromNullOr(Schema.Finite),
				gramsEstimated: Schema.Boolean,
				// The token of the print's question, which the link of an alert for a finished print carries. An alert stored before the question existed has none.
				answerToken: Schema.OptionFromOptionalKey(Schema.String),
			}),
		),
	},
	// The code is the printer's own number for the error.
	PrinterProblem: {
		plate,
		code: Schema.Int,
		// Bambu's sentence for the code, when the table had one as the alert was written.
		text: Schema.OptionFromOptionalNullOr(Schema.String),
	},
	PrinterLost: { plate },
	UpkeepDue: { taskName: Schema.String, ownerName: Schema.String },
	// The lines name the slots whose spool holds less than the plate needs, in words.
	FilamentShort: { plate, lines: Schema.Array(Schema.String) },
	// The lines name the slots whose spool is not what the printer reports for them, in words.
	SlotMismatch: { lines: Schema.Array(Schema.String) },
	// The unit's humidity in percent, the limit it stayed above, and for how many minutes.
	AmsHumidityHigh: {
		unit: AmsUnitName,
		percent: Schema.Int,
		limit: Schema.Int,
		minutes: Schema.Int,
	},
	// The Studio driver could not find a control by its label, which means a Studio update moved or renamed it.
	StudioControlMissing: { message: Schema.String },
	// Everything that was held through quiet hours.
	Summary: { alerts: Schema.Array(AlertMessage) },
	Test: { phoneId: AlertPhoneId },
})
export type AlertSubject = typeof AlertSubject.Type

// The sending of one alert to one phone.
export const PhoneSend = Schema.TaggedUnion({
	Pending: { phoneId: AlertPhoneId, attempts: Schema.Int, nextAttemptAt: Schema.Date },
	Delivered: { phoneId: AlertPhoneId },
	// The push service no longer knows the phone, so its registration is deleted.
	Refused: { phoneId: AlertPhoneId },
	Failed: { phoneId: AlertPhoneId, reason: Schema.String },
})
export type PhoneSend = typeof PhoneSend.Type

export const NotSentReason = Schema.Literals(["noPhone", "tooLate"])
export type NotSentReason = typeof NotSentReason.Type

export const AlertDelivery = Schema.TaggedUnion({
	// Not yet taken up by the sender.
	Waiting: {},
	// Kept until quiet hours end.
	Held: {},
	// No attempt is planned after until.
	Sending: { until: Schema.Date, phones: Schema.Array(PhoneSend) },
	// Every phone has had its last attempt.
	Sent: { phones: Schema.Array(PhoneSend) },
	Summarised: { summaryId: AlertId },
	NotSent: { reason: NotSentReason },
})
export type AlertDelivery = typeof AlertDelivery.Type

// The tag of a delivery, which the database keeps as a column of its own to find alerts by.
export const AlertState = Schema.Literals([
	"Waiting",
	"Held",
	"Sending",
	"Sent",
	"Summarised",
	"NotSent",
])
export type AlertState = typeof AlertState.Type

export const Alert = Schema.Struct({
	id: AlertId,
	// Names what the alert is about. Only one open alert can hold a key, so a thing is announced once.
	key: Schema.String,
	subject: AlertSubject,
	createdAt: Schema.Date,
	// The sender leaves the alert alone before this moment. None when it has nothing left to do by itself.
	dueAt: Schema.OptionFromNullOr(Schema.Date),
	delivery: AlertDelivery,
})
export type Alert = typeof Alert.Type
