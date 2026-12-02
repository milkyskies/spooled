import { type Option, Schema } from "effect"

// A fault the printer lists. The key is the hex string that Bambu's table of texts is keyed by, and the code is the same number as the printer's screen shows it.
export class PrinterFault extends Schema.Class<PrinterFault>("PrinterFault")({
	key: Schema.String,
	code: Schema.String,
	text: Schema.OptionFromNullOr(Schema.String),
}) {}

// A fault as kept with a finished print. The text is looked up when the print is recorded.
export const SeenFault = Schema.Struct({ key: Schema.String, code: Schema.String })
export type SeenFault = typeof SeenFault.Type

export const withText = (fault: PrinterFault, text: Option.Option<string>) =>
	new PrinterFault({ ...fault, text })
