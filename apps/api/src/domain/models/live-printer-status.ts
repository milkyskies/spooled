import { Option, Schema } from "effect"
import { PrinterFault } from "./printer-fault"
import { QueueEntryId } from "./queue-entry"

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
)({ queueEntryId: Schema.OptionFromNullOr(QueueEntryId) }) {}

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
