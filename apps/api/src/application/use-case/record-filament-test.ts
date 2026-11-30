import { DateTime, Effect, Option, Schema } from "effect"
import type { BedNotFound } from "../../domain/models/bed-not-found"
import type { BedRetired } from "../../domain/models/bed-retired"
import { FilamentHasNoSettings } from "../../domain/models/filament-has-no-settings"
import type { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentNotUsableOnBed } from "../../domain/models/filament-not-usable-on-bed"
import { type FilamentTest, FilamentTestId } from "../../domain/models/filament-test"
import type { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import { NozzlePosition } from "../../domain/models/fitted-position"
import type { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import type { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import type { NozzleRetired } from "../../domain/models/nozzle-retired"
import { PrintJobId } from "../../domain/models/print-job-id"
import type { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { BedKey, FilamentKey, Moment, NonBlankText, NozzleKey } from "../../domain/models/values"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DbError } from "../../domain/repositories/db-error"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { Transactor } from "../../domain/repositories/transactor"
import { isUsableOn, settingsFor } from "../../domain/services/filament-tests"
import { IdGenerator } from "../../domain/services/id-generator"
import { bedToFit, nozzleToFit } from "./find-item-to-fit"
import { getFilamentByKey } from "./get-filament-by-key"
import { getFilamentTest } from "./get-filament-test"
import { requirePrintJob } from "./require-print-job"

export const RecordFilamentTestInput = Schema.Struct({
	filamentKey: FilamentKey,
	position: NozzlePosition.annotate({
		description: "The side of the toolhead that printed the filament.",
	}),
	nozzleKey: NozzleKey.annotate({ description: "The nozzle that was in that position." }),
	bedKey: BedKey.annotate({ description: "The build plate it was printed on." }),
	testedAt: Schema.optionalKey(Moment).annotate({
		description: "When the test was printed. Leave it out for now.",
	}),
	passed: Schema.Boolean.annotate({
		description: "True when the print came out well, so the settings work on this setup.",
	}),
	notes: Schema.OptionFromOptionalNullOr(NonBlankText),
	printJobId: Schema.OptionFromOptionalNullOr(PrintJobId).annotate({
		description: "The recorded print job of the test, from ListPrintJobs.",
	}),
})
export type RecordFilamentTestInput = typeof RecordFilamentTestInput.Type

const store = (input: RecordFilamentTestInput) =>
	Effect.gen(function* () {
		const tests = yield* FilamentTestRepository
		const ids = yield* IdGenerator
		const filament = yield* getFilamentByKey(input.filamentKey)
		const nozzle = yield* nozzleToFit(input.position, input.nozzleKey)
		const bed = yield* bedToFit(input.bedKey)

		if (!isUsableOn(filament, bed.bedType)) {
			return yield* new FilamentNotUsableOnBed({ key: filament.key, bedType: bed.bedType })
		}

		const settings = settingsFor(filament, nozzle.diameterMm, bed.bedType)

		if (Option.isNone(settings)) {
			return yield* new FilamentHasNoSettings({
				key: filament.key,
				diameterMm: nozzle.diameterMm,
			})
		}

		yield* requirePrintJob(input.printJobId)

		const id = FilamentTestId.make(yield* ids.nextId())
		const now = yield* DateTime.nowAsDate

		yield* tests.insert({
			id,
			filamentId: filament.id,
			position: input.position,
			nozzleId: nozzle.id,
			bedId: bed.id,
			testedAt: input.testedAt ?? now,
			passed: input.passed,
			notes: input.notes,
			printJobId: input.printJobId,
			...settings.value,
		})

		return yield* getFilamentTest(id)
	})

export const recordFilamentTest = (
	input: RecordFilamentTestInput,
): Effect.Effect<
	FilamentTest,
	| DbError
	| FilamentNotFound
	| NozzleNotFound
	| BedNotFound
	| NozzleRetired
	| BedRetired
	| NozzleDoesNotFit
	| FilamentHasNoSettings
	| FilamentNotUsableOnBed
	| PrintJobNotFound
	| FilamentTestNotFound,
	| FilamentRepository
	| FilamentTestRepository
	| NozzleRepository
	| BedRepository
	| PrintJobRepository
	| Transactor
	| IdGenerator
> =>
	Effect.gen(function* () {
		const transactor = yield* Transactor

		return yield* transactor.run(store(input))
	}).pipe(
		Effect.withSpan("recordFilamentTest", { attributes: { "filament.key": input.filamentKey } }),
	)
