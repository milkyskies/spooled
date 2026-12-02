import { Effect, Schema } from "effect"
import type { SpoolFileInvalid, SpoolImportPreview } from "../../domain/models/spool-file"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import { planSpoolImport } from "./plan-spool-import"

export const PreviewSpoolImportInput = Schema.Struct({
	csv: Schema.String.annotate({
		description: "The text of the file, read as UTF-8, with the header on the first line.",
	}),
})
export type PreviewSpoolImportInput = typeof PreviewSpoolImportInput.Type

// Writes nothing.
export const previewSpoolImport = (
	input: PreviewSpoolImportInput,
): Effect.Effect<
	SpoolImportPreview,
	DbError | SpoolFileInvalid,
	FilamentRepository | SpoolRepository
> =>
	planSpoolImport(input.csv).pipe(
		Effect.map((plan) => plan.preview),
		Effect.withSpan("previewSpoolImport"),
	)
