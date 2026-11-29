import { Schema } from "effect"
import { Name, Slug } from "./values"

export const DesignId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("DesignId"))
export type DesignId = typeof DesignId.Type

export const DesignStatus = Schema.Literals([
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
	notes: Schema.OptionFromNullOr(Schema.String),
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}
