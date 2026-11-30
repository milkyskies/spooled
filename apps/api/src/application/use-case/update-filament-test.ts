import { Effect, Option, Schema, Struct } from "effect"
import { type FilamentTest, FilamentTestId } from "../../domain/models/filament-test"
import type { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { Moment, NonBlankText } from "../../domain/models/values"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { getFilamentTest } from "./get-filament-test"
import { requirePrintJob } from "./require-print-job"

// The setup of a test is not correctable, because the copied settings belong to it.
export const UpdateFilamentTestChanges = Schema.Struct({
	testedAt: Schema.optionalKey(Moment),
	passed: Schema.optionalKey(Schema.Boolean),
	notes: Schema.optionalKey(
		Schema.OptionFromNullOr(
			NonBlankText.annotate({
				description: "Omit to keep the current notes. Pass null to clear them.",
			}),
		),
	),
	printJobId: Schema.optionalKey(
		Schema.OptionFromNullOr(
			PrintJobId.annotate({
				description: "Omit to keep the current print job. Pass null to clear it.",
			}),
		),
	),
})

export const UpdateFilamentTestInput = Schema.Struct({
	id: FilamentTestId.annotate({ description: "The id of the test, from ListFilamentTests." }),
	...UpdateFilamentTestChanges.fields,
})
export type UpdateFilamentTestInput = typeof UpdateFilamentTestInput.Type

const store = (input: UpdateFilamentTestInput) =>
	Effect.gen(function* () {
		const tests = yield* FilamentTestRepository

		yield* getFilamentTest(input.id)
		yield* requirePrintJob(input.printJobId ?? Option.none())
		yield* tests.update(input.id, Struct.omit(input, ["id"]))

		return yield* getFilamentTest(input.id)
	})

export const updateFilamentTest = (
	input: UpdateFilamentTestInput,
): Effect.Effect<
	FilamentTest,
	DbError | FilamentTestNotFound | PrintJobNotFound,
	FilamentRepository | FilamentTestRepository | PrintJobRepository | Transactor
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(Effect.withSpan("updateFilamentTest", { attributes: { "filament_test.id": input.id } }))
