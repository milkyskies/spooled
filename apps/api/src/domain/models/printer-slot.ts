import { Schema } from "effect"
import { SpoolId } from "./spool"
import { FilamentKey } from "./values"

export const SlotName = Schema.String.check(
	Schema.isPattern(/^(ams[1-4]-[1-4]|external)$/u, {
		expected: "an AMS tray from ams1-1 to ams4-4, or external",
	}),
).pipe(Schema.brand("SlotName"))
export type SlotName = typeof SlotName.Type

export class PrinterSlot extends Schema.Class<PrinterSlot>("PrinterSlot")({
	slot: SlotName,
	spoolId: Schema.OptionFromNullOr(SpoolId),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export class ListedPrinterSlot extends PrinterSlot.extend<ListedPrinterSlot>("ListedPrinterSlot")({
	filamentKey: Schema.OptionFromNullOr(FilamentKey),
}) {}
