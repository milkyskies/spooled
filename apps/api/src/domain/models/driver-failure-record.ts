import { Schema } from "effect"
import { DriverFailure } from "./driver-failure"

// One driver command that failed, kept so the owner and the assistants can see what broke and why.
export class DriverFailureRecord extends Schema.Class<DriverFailureRecord>("DriverFailureRecord")({
	id: Schema.String,
	at: Schema.Date,
	command: Schema.Record(Schema.String, Schema.Unknown).annotate({
		description:
			'The command spooled asked the driver for, such as { kind: "pause" } or { kind: "slot-set", slot: "A2", preset: "…" }. Signed file links are left out.',
	}),
	failure: DriverFailure,
}) {}
