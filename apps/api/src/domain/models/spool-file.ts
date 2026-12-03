import { Schema } from "effect"

export class SpoolFileInvalid extends Schema.TaggedError<SpoolFileInvalid>()("SpoolFileInvalid", {
	reason: Schema.String,
}) {
	readonly category = "invalid"
	readonly retry = "after-fix"
	readonly fix = "Fix the file and send it again"

	override get message() {
		return this.reason
	}
}

export const ImportOutcome = Schema.Literals(["ready", "skipped", "error"])
export type ImportOutcome = typeof ImportOutcome.Type

// The cells are the text of the file, so a row that cannot be read still shows what it said.
export class SpoolImportRow extends Schema.Class<SpoolImportRow>("SpoolImportRow")({
	line: Schema.Int.annotate({
		description: "The line of the file, counting the header as line 1.",
	}),
	outcome: ImportOutcome,
	reason: Schema.OptionFromNullOr(Schema.String).annotate({
		description: "Why the row is skipped or in error. Absent for a ready row.",
	}),
	possibleDuplicate: Schema.Boolean.annotate({
		description:
			"True when a row without an id repeats the filament, shop, date and price of a spool that exists. The owner may skip it.",
	}),
	filamentKey: Schema.String,
	shop: Schema.String,
	purchasedOn: Schema.String,
	priceYen: Schema.String,
	netGrams: Schema.String,
}) {}

export class SpoolImportPreview extends Schema.Class<SpoolImportPreview>("SpoolImportPreview")({
	rows: Schema.Array(SpoolImportRow),
	unknownColumns: Schema.Array(Schema.String).annotate({
		description: "Columns of the file that import does not use. They are ignored.",
	}),
}) {}

export class SpoolImportResult extends Schema.Class<SpoolImportResult>("SpoolImportResult")({
	added: Schema.Int,
}) {}
