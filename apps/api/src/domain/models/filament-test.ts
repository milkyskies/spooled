import { Schema } from "effect"
import { BedType } from "./bed"
import { BedTemperatureC, NozzleTemperatureC, SlicerPreset } from "./filament-settings"
import { NozzlePosition } from "./fitted-position"
import { NozzleDiameterMm } from "./nozzle"
import { PrintJobId } from "./print-job-id"
import { BedKey, FilamentKey, NonBlankText, NozzleKey } from "./values"

export const FilamentTestId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("FilamentTestId"),
)
export type FilamentTestId = typeof FilamentTestId.Type

// The filament's settings on one nozzle diameter and one build plate type.
export const TestedSettings = Schema.Struct({
	slicerPreset: SlicerPreset,
	nozzleTemperatureC: Schema.OptionFromNullOr(NozzleTemperatureC),
	bedTemperatureC: Schema.OptionFromNullOr(BedTemperatureC),
})
export type TestedSettings = typeof TestedSettings.Type

const recordedFields = {
	id: FilamentTestId,
	filamentKey: FilamentKey,
	position: NozzlePosition,
	nozzleKey: NozzleKey,
	bedKey: BedKey,
	testedAt: Schema.Date,
	passed: Schema.Boolean,
	notes: Schema.OptionFromNullOr(NonBlankText),
	printJobId: Schema.OptionFromNullOr(PrintJobId),
	...TestedSettings.fields,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}

// A test as stored, with what its nozzle and build plate are now.
export const StoredFilamentTest = Schema.Struct({
	...recordedFields,
	nozzleDiameterMm: NozzleDiameterMm,
	bedType: BedType,
})
export type StoredFilamentTest = typeof StoredFilamentTest.Type

// A test print that shows whether the settings work on this printer.
export class FilamentTest extends Schema.Class<FilamentTest>("FilamentTest")({
	...recordedFields,
	current: Schema.Boolean.annotate({
		description:
			"True while the filament's settings for the nozzle's diameter and the build plate's type still equal the ones the test was printed with.",
	}),
}) {}
