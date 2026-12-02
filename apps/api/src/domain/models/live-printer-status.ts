import { Option, Schema } from "effect"
import { PrinterFault } from "./printer-fault"
import { QueueEntryId } from "./queue-entry"
import { SlotLine } from "./slot-line"

export const PrinterState = Schema.Literals([
	"offline",
	"idle",
	"printing",
	"paused",
	"finished",
	"failed",
])
export type PrinterState = typeof PrinterState.Type

// What the latest report from the printer says. Nothing of it is stored.
export class PrinterReading extends Schema.Class<PrinterReading>("PrinterReading")({
	connected: Schema.Boolean,
	state: PrinterState,
	plate: Schema.OptionFromNullOr(Schema.String),
	progressPercent: Schema.OptionFromNullOr(Schema.Int),
	remainingMinutes: Schema.OptionFromNullOr(Schema.Int),
	layer: Schema.OptionFromNullOr(Schema.Int),
	totalLayers: Schema.OptionFromNullOr(Schema.Int),
	startedAt: Schema.OptionFromNullOr(Schema.Date),
	updatedAt: Schema.OptionFromNullOr(Schema.Date),
	faults: Schema.Array(PrinterFault),
}) {}

export class LivePrinterStatus extends PrinterReading.extend<LivePrinterStatus>(
	"LivePrinterStatus",
)({
	queueEntryId: Schema.OptionFromNullOr(QueueEntryId),
	slotLines: Schema.Array(SlotLine).annotate({
		description:
			"While a print runs, the slot each filament of its plate comes from, with the grams recorded on the spool there against the grams the plate needs, as the slots are now. A line other than Enough is a warning only, and nothing stops the print. Empty when nothing prints or spooled did not read the plate.",
	}),
}) {}

// A reading with nothing to say about a print, as when the printer is offline or idle.
export const blankReading = ({
	connected,
	state,
	updatedAt,
	faults = [],
}: Pick<PrinterReading, "connected" | "state" | "updatedAt"> &
	Partial<Pick<PrinterReading, "faults">>) =>
	new PrinterReading({
		connected,
		state,
		updatedAt,
		plate: Option.none(),
		progressPercent: Option.none(),
		remainingMinutes: Option.none(),
		layer: Option.none(),
		totalLayers: Option.none(),
		startedAt: Option.none(),
		faults,
	})
