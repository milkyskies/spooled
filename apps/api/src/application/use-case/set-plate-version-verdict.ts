import { Effect, Schema } from "effect"
import { PlateVersionId, Verdict } from "../../domain/models/plate-version"
import { NonBlankText } from "../../domain/models/values"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { requirePlateVersion } from "./require-plate-version"

export const SetPlateVersionVerdictInput = Schema.Struct({
	id: PlateVersionId,
	verdict: Verdict.annotate({
		description:
			"The owner's verdict: untested, works, works-with-changes or failed. Only write one the owner has said.",
	}),
	reason: Schema.OptionFromOptionalNullOr(
		NonBlankText.annotate({ description: 'Why, such as "the hooks do not lock".' }),
	),
})
export type SetPlateVersionVerdictInput = typeof SetPlateVersionVerdictInput.Type

export const setPlateVersionVerdict = (input: SetPlateVersionVerdictInput) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		yield* requirePlateVersion(input.id)
		yield* versions.update(input.id, { verdict: input.verdict, verdictReason: input.reason })

		return yield* requirePlateVersion(input.id)
	}).pipe(Effect.withSpan("setPlateVersionVerdict", { attributes: { "version.id": input.id } }))
