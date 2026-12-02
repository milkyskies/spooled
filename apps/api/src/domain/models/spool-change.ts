import { Schema } from "effect"
import { PrintJobId } from "./print-job-id"
import { SpoolId } from "./spool"
import { Grams } from "./values"

export const SpoolChangeId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("SpoolChangeId"),
)
export type SpoolChangeId = typeof SpoolChangeId.Type

// The database check on the kind column is built from this list.
export const SpoolChangeKind = Schema.Literals([
	"opening",
	"bought",
	"imported",
	"printed",
	"printCorrected",
	"weighed",
	"adjusted",
]).annotate({
	description:
		"What changed the spool: opening (the grams it had when the list began), bought, imported (from a spool file), printed, printCorrected (a print's grams were changed), weighed (set from a scale) or adjusted (set without a scale).",
})
export type SpoolChangeKind = typeof SpoolChangeKind.Type

export const SpoolOpeningKind = Schema.Literals(["bought", "imported"])
export type SpoolOpeningKind = typeof SpoolOpeningKind.Type

// One row of a spool's list. Rows are only added, and the grams left on the spool are the sum of its rows.
export class SpoolChange extends Schema.Class<SpoolChange>("SpoolChange")({
	id: SpoolChangeId,
	spoolId: SpoolId,
	kind: SpoolChangeKind,
	grams: Schema.Finite.annotate({
		description:
			"What the spool gained, negative for what it lost. A print that takes more than is left takes only what was left.",
	}),
	leftGrams: Grams.annotate({ description: "The grams left on the spool after this change." }),
	at: Schema.Date.annotate({
		description: "When it happened: the end of the print, or when it was saved.",
	}),
	actor: Schema.String.annotate({ description: "The name of the API key that saved the change." }),
	reason: Schema.OptionFromNullOr(Schema.String),
	printJobId: Schema.OptionFromNullOr(PrintJobId),
}) {}
