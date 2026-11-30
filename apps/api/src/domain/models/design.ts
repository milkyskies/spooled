import { Schema } from "effect"
import { FirstOpenTask } from "./task"
import { Name, Slug } from "./values"

export const DesignId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("DesignId"))
export type DesignId = typeof DesignId.Type

export const DesignStatus = Schema.Literals([
	"idea",
	"drafting",
	"modelled",
	"printed",
	"selling",
	"retired",
])
export type DesignStatus = typeof DesignStatus.Type

export class Design extends Schema.Class<Design>("Design")({
	id: DesignId,
	slug: Slug,
	name: Name,
	status: DesignStatus,
	openTaskCount: Schema.Int,
	// The next step. Null means the design has no open task.
	firstOpenTask: Schema.OptionFromNullOr(FirstOpenTask),
	notes: Schema.OptionFromNullOr(Schema.String),
	// When the design's picture was last stored. Null means the design has no picture.
	pictureUpdatedAt: Schema.OptionFromNullOr(Schema.Date),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
