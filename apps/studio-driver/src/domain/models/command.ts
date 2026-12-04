import { Schema } from "effect"
import { Failure } from "./failure"

export const ButtonKind = Schema.Literals(["pause", "resume", "stop"])
export type ButtonKind = typeof ButtonKind.Type

export const ButtonCommand = Schema.Struct({ kind: ButtonKind })
export type ButtonCommand = typeof ButtonCommand.Type

export const SpeedLevel = Schema.Literals(["silent", "standard", "sport", "ludicrous"])
export type SpeedLevel = typeof SpeedLevel.Type

export const SpeedSet = Schema.Struct({ kind: Schema.Literal("speed"), level: SpeedLevel })
export type SpeedSet = typeof SpeedSet.Type

export const HeaterName = Schema.Literals(["left-nozzle", "right-nozzle", "bed", "chamber"])
export type HeaterName = typeof HeaterName.Type

// 0 turns the heater off. Studio's own field refuses more than the printer's limit.
export const TemperatureSet = Schema.Struct({
	kind: Schema.Literal("temperature"),
	heater: HeaterName,
	targetC: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 300 })),
})
export type TemperatureSet = typeof TemperatureSet.Type

export const FanName = Schema.Literals(["part", "left-aux", "right-aux", "exhaust"])
export type FanName = typeof FanName.Type

// Studio's fan control moves in steps of ten percent.
export const FanSet = Schema.Struct({
	kind: Schema.Literal("fan"),
	fan: FanName,
	percent: Schema.Int.check(
		Schema.isBetween({ minimum: 0, maximum: 100 }),
		Schema.isMultipleOf(10),
	),
})
export type FanSet = typeof FanSet.Type

// plate counts from 1, as Studio's plates and the sliced file's Metadata/plate_<n>.gcode do.
export const PrintPrepare = Schema.Struct({
	kind: Schema.Literal("print-prepare"),
	fileUrl: Schema.String,
	plate: Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)),
})
export type PrintPrepare = typeof PrintPrepare.Type

export const PrintSend = Schema.Struct({
	kind: Schema.Literal("print-send"),
	prepareId: Schema.String,
})
export type PrintSend = typeof PrintSend.Type

export const PrintCancel = Schema.Struct({
	kind: Schema.Literal("print-cancel"),
	prepareId: Schema.String,
})
export type PrintCancel = typeof PrintCancel.Type

// fileUrl links to a .bbsflmt: a zip of filament preset files, the format Studio's File > Import > Import Configs reads.
export const PresetsImport = Schema.Struct({
	kind: Schema.Literal("presets-import"),
	fileUrl: Schema.String,
})
export type PresetsImport = typeof PresetsImport.Type

export const PresetsDelete = Schema.Struct({
	kind: Schema.Literal("presets-delete"),
	names: Schema.NonEmptyArray(Schema.String.check(Schema.isNonEmpty())),
})
export type PresetsDelete = typeof PresetsDelete.Type

// The AMS slots and the external spool holder, as Studio's Device tab names them.
export const SlotName = Schema.Literals(["A1", "A2", "A3", "A4", "Ext"])
export type SlotName = typeof SlotName.Type

export const SlotSet = Schema.Struct({
	kind: Schema.Literal("slot-set"),
	slot: SlotName,
	preset: Schema.String.check(Schema.isNonEmpty()),
})
export type SlotSet = typeof SlotSet.Type

// One object of the printing plate, as the sliced file's slice_info.config names it. id is the object's identify_id, the number the printer's skip_objects command and its s_obj list use.
export const PlateObject = Schema.Struct({
	id: Schema.Number.check(Schema.isInt()),
	name: Schema.String,
})
export type PlateObject = typeof PlateObject.Type

// objects is every object of the printing plate, so the driver can tell Studio's rows apart: Studio lists them by name in identify_id order, and copies of one part share a name. objectIds are the ones to skip.
export const SkipObjects = Schema.Struct({
	kind: Schema.Literal("skip-objects"),
	objectIds: Schema.NonEmptyArray(Schema.Number.check(Schema.isInt())),
	objects: Schema.NonEmptyArray(PlateObject),
})
export type SkipObjects = typeof SkipObjects.Type

// Load feeds the slot's filament to the nozzle its AMS is connected to, and Unload pulls it back. Both heat that nozzle first.
export const SlotLoad = Schema.Struct({ kind: Schema.Literal("slot-load"), slot: SlotName })
export type SlotLoad = typeof SlotLoad.Type

export const SlotUnload = Schema.Struct({ kind: Schema.Literal("slot-unload"), slot: SlotName })
export type SlotUnload = typeof SlotUnload.Type

export type FeedCommand = SlotLoad | SlotUnload

// The commands carried out on the Device tab, which the driver opens before it answers, and the word a Device tab button and its confirmation carry.
export type DeviceCommand =
	| ButtonCommand
	| FeedCommand
	| SkipObjects
	| SpeedSet
	| TemperatureSet
	| FanSet
export type DeviceVerb = ButtonKind | "load" | "unload"

export const Command = Schema.Union([
	ButtonCommand,
	SlotLoad,
	SlotUnload,
	SpeedSet,
	TemperatureSet,
	FanSet,
	PrintPrepare,
	PrintSend,
	PrintCancel,
	PresetsImport,
	PresetsDelete,
	SlotSet,
	SkipObjects,
])
export type Command = typeof Command.Type

export const CommandId = Schema.String.check(Schema.isUUID())

export const CommandState = Schema.Literals(["running", "sent", "failed"])

// One filament of the plate and the slot Studio's Send print job dialog gives it. slot is written as the dialog shows it, such as "A2" or "Ext".
export const SlotMapping = Schema.Struct({
	filament: Schema.String,
	colourHex: Schema.OptionFromNullOr(Schema.String),
	slot: Schema.String,
})
export type SlotMapping = typeof SlotMapping.Type

// sent means the click and any confirmation went through, not that the printer obeyed. A finished print-prepare also carries the dialog's mapping and the prepareId that print-send and print-cancel name. A failed command carries its failure.
export const CommandStatus = Schema.Struct({
	state: CommandState,
	error: Schema.OptionFromOptionalKey(Failure),
	mapping: Schema.OptionFromOptionalKey(Schema.Array(SlotMapping)),
	prepareId: Schema.OptionFromOptionalKey(Schema.String),
})
export type CommandStatus = typeof CommandStatus.Type

export const CommandAccepted = Schema.Struct({ id: CommandId })

// The command was not taken, because another one holds Studio.
export class CommandBusy extends Schema.TaggedError<CommandBusy>()("CommandBusy", {
	error: Failure,
}) {}

// The command was not taken, because Studio cannot be driven now.
export class StudioUnavailable extends Schema.TaggedError<StudioUnavailable>()(
	"StudioUnavailable",
	{ error: Failure },
) {}

export class CommandNotFound extends Schema.TaggedError<CommandNotFound>()("CommandNotFound", {
	id: Schema.String,
}) {}
