import { type Option, Schema } from "effect"
import { ColourHex } from "./filament"
import { SpoolId } from "./spool"
import { FilamentKey } from "./values"

export const SlotName = Schema.String.check(
	Schema.isPattern(/^(ams[1-4]-[1-4]|amsht[1-8]-1|external2?)$/u, {
		expected: "an AMS tray from ams1-1 to ams4-4, amsht1-1 to amsht8-1, external or external2",
	}),
).pipe(Schema.brand("SlotName"))
export type SlotName = typeof SlotName.Type

// Manual is a choice made with LoadSpool, auto one the listener made from the tray, and asked a tray the listener could not decide.
export const SlotAssignment = Schema.Literals(["manual", "auto", "asked"])
export type SlotAssignment = typeof SlotAssignment.Type

// What the printer says one tray holds: the filament the user picked on the printer, or the one an RFID tag named.
export type TrayValues = {
	readonly material: Option.Option<string>
	readonly colourHex: Option.Option<string>
	readonly presetId: Option.Option<string>
}

export class PrinterSlot extends Schema.Class<PrinterSlot>("PrinterSlot")({
	slot: SlotName,
	spoolId: Schema.OptionFromNullOr(SpoolId),
	reportedMaterial: Schema.OptionFromNullOr(Schema.String),
	reportedColourHex: Schema.OptionFromNullOr(ColourHex),
	reportedPresetId: Schema.OptionFromNullOr(Schema.String),
	// None until the printer has reported the tray.
	reportedAt: Schema.OptionFromNullOr(Schema.Date),
	// None until the printer says the tray is empty while a spool is recorded in it. The slot keeps the spool for a while after that, because a message that says empty is not always true.
	emptySince: Schema.OptionFromNullOr(Schema.Date),
	assignment: SlotAssignment,
	candidateSpoolIds: Schema.Array(SpoolId),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class ListedPrinterSlot extends PrinterSlot.extend<ListedPrinterSlot>("ListedPrinterSlot")({
	filamentKey: Schema.OptionFromNullOr(FilamentKey),
}) {}
