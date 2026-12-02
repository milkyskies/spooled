import { Schema } from "effect"
import { PrinterJobId } from "./print-job"
import { PrintJobId } from "./print-job-id"

export const PrintEventId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PrintEventId"))
export type PrintEventId = typeof PrintEventId.Type

export const PrintEventKind = Schema.Literals(["print_started", "print_ended"])
export type PrintEventKind = typeof PrintEventKind.Type

// A fact that already happened. It is saved once and never changed.
export class PrintEvent extends Schema.Class<PrintEvent>("PrintEvent")({
	id: PrintEventId,
	kind: PrintEventKind,
	// Names the fact, so the printer reporting it twice saves it once.
	key: Schema.String,
	printerJobId: Schema.OptionFromNullOr(PrinterJobId),
	printJobId: Schema.OptionFromNullOr(PrintJobId),
	plateName: Schema.OptionFromNullOr(Schema.String),
	occurredAt: Schema.Date,
}) {}
