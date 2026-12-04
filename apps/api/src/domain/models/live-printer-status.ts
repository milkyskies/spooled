import { Effect, Option, Schema } from "effect"
import { AmsUnitReading } from "./ams-unit"
import { NozzlePosition } from "./fitted-position"
import { PrinterFault } from "./printer-fault"
import { FanName, SpeedLevel } from "./printer-setting"
import { SlotName } from "./printer-slot"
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

// A heater's temperature in degrees, and the one it is heating to. The target is None when the printer has not reported one.
export const Heater = Schema.Struct({
	current: Schema.Finite,
	target: Schema.OptionFromNullOr(Schema.Finite),
})
export type Heater = typeof Heater.Type

export const Fan = Schema.Struct({ id: FanName, name: Schema.String, percent: Schema.Int })
export type Fan = typeof Fan.Type

// The slot whose filament reaches a nozzle now. The slot is None when the nozzle holds no filament from any slot.
export const NozzleFeed = Schema.Struct({
	nozzle: NozzlePosition,
	slot: Schema.OptionFromNullOr(SlotName),
})
export type NozzleFeed = typeof NozzleFeed.Type

// The live facts of the printer beyond the print. A fact the printer never reported is None, not zero.
export const detailFields = {
	// The printer's stage in words, or None when it is in no stage.
	stage: Schema.OptionFromNullOr(Schema.String),
	nozzle: Schema.OptionFromNullOr(Heater),
	bed: Schema.OptionFromNullOr(Heater),
	chamber: Schema.OptionFromNullOr(Heater),
	leftNozzle: Schema.OptionFromNullOr(Heater),
	rightNozzle: Schema.OptionFromNullOr(Heater),
	doorOpen: Schema.OptionFromNullOr(Schema.Boolean),
	fans: Schema.Array(Fan),
	speed: Schema.OptionFromNullOr(SpeedLevel),
	feeds: Schema.Array(NozzleFeed).annotate({
		description:
			"Which slot each nozzle is loaded from, for the nozzles the printer has reported. slot is null when the nozzle holds no filament from any slot.",
	}),
}

export type PrinterDetails = Schema.Struct.Type<typeof detailFields>

export const noDetails: PrinterDetails = {
	stage: Option.none(),
	nozzle: Option.none(),
	bed: Option.none(),
	chamber: Option.none(),
	leftNozzle: Option.none(),
	rightNozzle: Option.none(),
	doorOpen: Option.none(),
	fans: [],
	speed: Option.none(),
	feeds: [],
}

// What the latest report from the printer says. Only the temperatures are kept, as history.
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
	// The units the printer reported on this connection, empty while it is offline.
	amsUnits: Schema.Array(AmsUnitReading).pipe(Schema.withConstructorDefault(Effect.succeed([]))),
	plateNumber: Schema.OptionFromNullOr(Schema.Int)
		.annotate({
			description:
				"The number of the plate printing, counted from 1 as the sliced file counts them. Null when the printer gave none.",
		})
		.pipe(Schema.withConstructorDefault(Effect.succeed(Option.none()))),
	skippedObjects: Schema.Array(Schema.Int)
		.annotate({
			description:
				"The objects the printer has skipped in the running print, by the id the sliced file gives them. Empty when it skipped none.",
		})
		.pipe(Schema.withConstructorDefault(Effect.succeed([]))),
	...detailFields,
}) {}

export class LivePrinterStatus extends PrinterReading.extend<LivePrinterStatus>(
	"LivePrinterStatus",
)({
	queueEntryId: Schema.OptionFromNullOr(QueueEntryId),
	slotLines: Schema.Array(SlotLine).annotate({
		description:
			"While a print runs, the slot each filament of its plate comes from, with the grams recorded on the spool there against the grams the plate needs, as the slots are now. A line other than Enough is a warning only, and nothing stops the print. Empty when nothing prints or spooled did not read the plate.",
	}),
	startBlockedBy: Schema.OptionFromNullOr(Schema.String).annotate({
		description:
			'Why no queued run can start now, such as "Printer busy until 18:57" or "Printer offline". StartPrint refuses with the same words. Null when the printer is free.',
	}),
}) {}

// A reading with nothing to say about a print, as when the printer is offline or idle.
export const blankReading = ({
	connected,
	state,
	updatedAt,
	faults = [],
	details = noDetails,
}: Pick<PrinterReading, "connected" | "state" | "updatedAt"> &
	Partial<Pick<PrinterReading, "faults">> & {
		readonly details?: PrinterDetails
	}) =>
	new PrinterReading({
		...details,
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
