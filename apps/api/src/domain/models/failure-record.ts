import { Schema } from "effect"
import { Failure } from "./failure"

export const FailureSource = Schema.Literals([
	"driver",
	"http",
	"mcp",
	"printer-listener",
	"camera",
	"alerts",
	"actions",
]).annotate({
	description:
		"Where the failure happened. driver: a command through Bambu Studio. http: a request of the web app or an API key. mcp: a tool call of an assistant. printer-listener: following the printer and keeping the books of its prints. camera: a camera video that stopped. alerts and actions: the jobs that send alerts and run follow-up actions.",
})
export type FailureSource = typeof FailureSource.Type

// One failure kept so the owner and the assistants can see what broke and why.
export class FailureRecord extends Schema.Class<FailureRecord>("FailureRecord")({
	id: Schema.String,
	at: Schema.Date,
	source: FailureSource,
	context: Schema.Record(Schema.String, Schema.Unknown).annotate({
		description:
			'What spooled was doing: the driver command such as { kind: "pause" } without its signed file link, the request such as { method: "POST", path: "/api/designs" }, the tool such as { tool: "CreateDesign" }, or the background step.',
	}),
	failure: Failure,
}) {}
