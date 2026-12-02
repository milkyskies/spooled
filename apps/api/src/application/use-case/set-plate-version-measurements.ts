import { Effect, Schema } from "effect"
import { Measurement, PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import { requirePlateVersion } from "./require-plate-version"

export const SetPlateVersionMeasurementsInput = Schema.Struct({
	id: PlateVersionId,
	measurements: Schema.Array(Measurement).annotate({
		description:
			"The caliper measurements of the printed version, beside their designed sizes. The list replaces the stored one. The difference is worked out when shown.",
	}),
})
export type SetPlateVersionMeasurementsInput = typeof SetPlateVersionMeasurementsInput.Type

export const setPlateVersionMeasurements = (input: SetPlateVersionMeasurementsInput) =>
	Effect.gen(function* () {
		const versions = yield* PlateVersionRepository

		yield* requirePlateVersion(input.id)
		yield* versions.update(input.id, { measurements: input.measurements })

		return yield* requirePlateVersion(input.id)
	}).pipe(
		Effect.withSpan("setPlateVersionMeasurements", { attributes: { "version.id": input.id } }),
	)
