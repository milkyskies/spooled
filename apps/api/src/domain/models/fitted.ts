import { Schema } from "effect"
import { Bed, BedId } from "./bed"
import { FittedPosition, NozzlePosition } from "./fitted-position"
import { Nozzle, NozzleFlow, NozzleId } from "./nozzle"
import { BedKey, NozzleKey } from "./values"

export const FittedAssignment = Schema.Literals(["manual", "auto", "asked"]).annotate({
	description:
		"manual is a choice made with SetFitted, auto one made from what the printer reports, and asked means several recorded items agree with the report, so the owner has to say which one it is.",
})
export type FittedAssignment = typeof FittedAssignment.Type

// What the printer last said about a nozzle. A blank value is stored as none.
export class StoredNozzlePosition extends Schema.Class<StoredNozzlePosition>(
	"StoredNozzlePosition",
)({
	position: NozzlePosition,
	nozzleId: Schema.OptionFromNullOr(NozzleId),
	reportedDiameterMm: Schema.OptionFromNullOr(Schema.Finite),
	reportedType: Schema.OptionFromNullOr(Schema.String),
	reportedSerial: Schema.OptionFromNullOr(Schema.String),
	reportedWear: Schema.OptionFromNullOr(Schema.Finite),
	// None until the printer has reported the position.
	reportedAt: Schema.OptionFromNullOr(Schema.Date),
	assignment: FittedAssignment,
	candidateNozzleIds: Schema.Array(NozzleId),
}) {}

export class StoredBedPosition extends Schema.Class<StoredBedPosition>("StoredBedPosition")({
	position: Schema.Literal("bed"),
	bedId: Schema.OptionFromNullOr(BedId),
	reportedId: Schema.OptionFromNullOr(Schema.String),
	reportedAt: Schema.OptionFromNullOr(Schema.Date),
	assignment: FittedAssignment,
	candidateBedIds: Schema.Array(BedId),
}) {}

// One way the fitted item and the printer's report disagree.
export const FittedMismatch = Schema.Struct({
	field: Schema.Literals(["serial", "diameterMm", "flow", "reportedId"]),
	// Null when the fitted item has no value recorded, and the reported one belongs to another item.
	fitted: Schema.NullOr(Schema.String),
	reported: Schema.String,
})
export type FittedMismatch = typeof FittedMismatch.Type

export const ReportedNozzle = Schema.Struct({
	diameterMm: Schema.OptionFromNullOr(Schema.Finite),
	// The printer's own type code, such as HS01.
	type: Schema.OptionFromNullOr(Schema.String),
	// What the type code means. Both are null for a code that cannot be placed.
	flow: Schema.OptionFromNullOr(NozzleFlow),
	material: Schema.OptionFromNullOr(Schema.String),
	serial: Schema.OptionFromNullOr(Schema.String),
	wear: Schema.OptionFromNullOr(Schema.Finite),
})
export type ReportedNozzle = typeof ReportedNozzle.Type

const fittedFields = {
	position: FittedPosition,
	assignment: FittedAssignment,
	reportedAt: Schema.OptionFromNullOr(Schema.Date),
	mismatches: Schema.Array(FittedMismatch).annotate({
		description:
			"Where the printer's report contradicts the fitted item. An empty list means the report agrees or says nothing.",
	}),
	contradicted: Schema.Boolean.annotate({
		description:
			"True when the report says something else is fitted. A nozzle with the reported serial is never contradicted, even if its recorded diameter or flow is wrong.",
	}),
	canRemember: Schema.Boolean.annotate({
		description:
			"True when the item was fitted by hand and the printer reports an id the item does not have yet. Ask the owner, then call SetFitted again with remember true.",
	}),
}

export class FittedNozzle extends Schema.Class<FittedNozzle>("FittedNozzle")({
	...fittedFields,
	position: NozzlePosition,
	nozzle: Schema.OptionFromNullOr(Nozzle),
	// Null until the printer has reported the position.
	reported: Schema.OptionFromNullOr(ReportedNozzle),
	candidateKeys: Schema.Array(NozzleKey),
}) {}

export class FittedBed extends Schema.Class<FittedBed>("FittedBed")({
	...fittedFields,
	position: Schema.Literal("bed"),
	bed: Schema.OptionFromNullOr(Bed),
	// The printer's own plate id, such as P0101. Nothing published says what the ids mean.
	reportedId: Schema.OptionFromNullOr(Schema.String),
	candidateKeys: Schema.Array(BedKey),
}) {}

export class Fitted extends Schema.Class<Fitted>("Fitted")({
	leftNozzle: FittedNozzle,
	rightNozzle: FittedNozzle,
	bed: FittedBed,
}) {}
