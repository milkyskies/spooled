import { Schema } from "effect"

export const AgentWriteId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("AgentWriteId"))
export type AgentWriteId = typeof AgentWriteId.Type

export const AgentWriteSubjectKind = Schema.Literals([
	"design",
	"product",
	"listing",
	"order",
	"spool",
	"plate",
	"printJob",
	"task",
	"filament",
	"workshopItem",
	"expense",
	"shoppingItem",
]).annotate({
	description:
		"The kind of record an assistant's call was about, taken from the identifier it sent. A call that names no record has no kind.",
})
export type AgentWriteSubjectKind = typeof AgentWriteSubjectKind.Type

// One call that changed something through the MCP tools. It keeps the name of the API key and never the key.
export class AgentWrite extends Schema.Class<AgentWrite>("AgentWrite")({
	id: AgentWriteId,
	actor: Schema.String.annotate({ description: "The name of the API key that made the call." }),
	tool: Schema.String,
	subjectKind: Schema.OptionFromNullOr(AgentWriteSubjectKind),
	subjectRef: Schema.OptionFromNullOr(Schema.String),
	at: Schema.Date,
}) {}

export class Assistant extends Schema.Class<Assistant>("Assistant")({
	name: Schema.String.annotate({ description: "The name of an API key." }),
	writeCount: Schema.Int,
	lastWriteAt: Schema.Date,
}) {}
