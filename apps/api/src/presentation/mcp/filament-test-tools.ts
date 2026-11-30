import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	DeleteFilamentTestInput,
	deleteFilamentTest,
} from "../../application/use-case/delete-filament-test"
import {
	ListFilamentTestsInput,
	listFilamentTests,
} from "../../application/use-case/list-filament-tests"
import {
	RecordFilamentTestInput,
	recordFilamentTest,
} from "../../application/use-case/record-filament-test"
import {
	UpdateFilamentTestInput,
	updateFilamentTest,
} from "../../application/use-case/update-filament-test"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { BedRetired } from "../../domain/models/bed-retired"
import { FilamentHasNoSettings } from "../../domain/models/filament-has-no-settings"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentNotUsableOnBed } from "../../domain/models/filament-not-usable-on-bed"
import { FilamentTest } from "../../domain/models/filament-test"
import { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleRetired } from "../../domain/models/nozzle-retired"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FilamentTestRepository } from "../../domain/repositories/filament-test-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const RecordFilamentTestTool = Tool.make("RecordFilamentTest", {
	description:
		"Record that a filament was test printed on this printer, and whether it passed. Takes filamentKey, position, nozzleKey, bedKey and passed, and optionally testedAt, notes and printJobId. The server copies the filament's preset and temperatures for that nozzle's diameter and that build plate's type, so record it before changing them. Record only what was really printed.",
	parameters: RecordFilamentTestInput,
	success: FilamentTest,
	failure: Schema.Union([
		FilamentNotFound,
		NozzleNotFound,
		BedNotFound,
		NozzleRetired,
		BedRetired,
		NozzleDoesNotFit,
		FilamentHasNoSettings,
		FilamentNotUsableOnBed,
		PrintJobNotFound,
	]),
})

const ListFilamentTestsTool = Tool.make("ListFilamentTests", {
	description:
		"Read the test prints, newest first, of one filament or of every one. current is true while the filament's settings still equal the ones printed with. A filament is tested on a position, nozzle and build plate when its newest current test there passed.",
	parameters: ListFilamentTestsInput,
	success: Schema.Struct({ tests: Schema.Array(FilamentTest) }),
	failure: FilamentNotFound,
}).annotate(Tool.Readonly, true)

const UpdateFilamentTestTool = Tool.make("UpdateFilamentTest", {
	description:
		"Record a correction to one test print, found by its id from ListFilamentTests: testedAt, passed, notes or printJobId. Only the fields you pass change, and null clears notes or printJobId. The filament, position, nozzle and build plate stay, because the copied settings belong to them. When one of those is wrong, delete the test and record it again.",
	parameters: UpdateFilamentTestInput,
	success: FilamentTest,
	failure: Schema.Union([FilamentTestNotFound, PrintJobNotFound]),
})

const DeleteFilamentTestTool = Tool.make("DeleteFilamentTest", {
	description:
		"Delete one test print that was recorded by mistake, found by its id from ListFilamentTests. A failed or outdated test is not a mistake, so keep it.",
	parameters: DeleteFilamentTestInput,
	success: FilamentTest,
	failure: FilamentTestNotFound,
})

export const FilamentTestsToolkit = Toolkit.make(
	RecordFilamentTestTool,
	ListFilamentTestsTool,
	UpdateFilamentTestTool,
	DeleteFilamentTestTool,
)

export const FilamentTestsToolHandlersLive = FilamentTestsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| FilamentRepository
			| FilamentTestRepository
			| NozzleRepository
			| BedRepository
			| PrintJobRepository
			| Transactor
			| IdGenerator
		>()

		return {
			RecordFilamentTest: (input) =>
				recordFilamentTest(input).pipe(
					Effect.catchTag(["DbError", "FilamentTestNotFound"], (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListFilamentTests: (input) =>
				listFilamentTests(input).pipe(
					Effect.map((tests) => ({ tests })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateFilamentTest: (input) =>
				updateFilamentTest(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			DeleteFilamentTest: (input) =>
				deleteFilamentTest(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
