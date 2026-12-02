import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	BeginPlateVersionInput,
	beginPlateVersion,
} from "../../application/use-case/begin-plate-version"
import {
	ListPlateVersionsInput,
	listPlateVersions,
} from "../../application/use-case/list-plate-versions"
import {
	MovePrintToVersionInput,
	movePrintToVersion,
} from "../../application/use-case/move-print-to-version"
import {
	SetPlateVersionMeasurementsInput,
	setPlateVersionMeasurements,
} from "../../application/use-case/set-plate-version-measurements"
import {
	SetPlateVersionVerdictInput,
	setPlateVersionVerdict,
} from "../../application/use-case/set-plate-version-verdict"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { BeganPlateVersion, PlateVersion } from "../../domain/models/plate-version"
import { PlateVersionNotFound } from "../../domain/models/plate-version-not-found"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { PrintOfAnotherPlate } from "../../domain/models/print-of-another-plate"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const BeginPlateVersionTool = Tool.make("BeginPlateVersion", {
	description:
		"Call this when a plate has been sliced, with the commit its files are at and, in one or two sentences, what changed. A version begins when the plate's newest version has already been printed. When the newest version has no print yet, its slice is replaced instead, so ten tries in the slicer leave one version. Do not call it for a slice with no change after a print. The result says whether a new version began and which number it got. The first version of a plate is number 1.",
	parameters: BeginPlateVersionInput,
	success: BeganPlateVersion,
	failure: PlateNotFound,
})

const ListPlateVersionsTool = Tool.make("ListPlateVersions", {
	description:
		"Read a plate's versions, newest first, by the plate's id from ListPlates: each with its number, commit, what changed, the owner's verdict and reason, its measurements and the ids of its prints. Read this before changing a plate, including the versions that failed and why.",
	parameters: ListPlateVersionsInput,
	success: Schema.Struct({ versions: Schema.Array(PlateVersion) }),
	failure: PlateNotFound,
}).annotate(Tool.Readonly, true)

const SetPlateVersionVerdictTool = Tool.make("SetPlateVersionVerdict", {
	description:
		"Write down the owner's verdict on one plate version: untested, works, works-with-changes or failed, with a reason. The verdict is about the version, not about a print: a print can succeed and its version still fail. Write only a verdict the owner has said, never one guessed from a photo or a measurement. A version with no print yet accepts a verdict.",
	parameters: SetPlateVersionVerdictInput,
	success: PlateVersion,
	failure: PlateVersionNotFound,
})

const SetPlateVersionMeasurementsTool = Tool.make("SetPlateVersionMeasurements", {
	description:
		'Replace the measurements of one plate version with the list given: each a name, the size designed and the size measured in mm, and an optional note such as "unreliable, the walls moved".',
	parameters: SetPlateVersionMeasurementsInput,
	success: PlateVersion,
	failure: PlateVersionNotFound,
})

const MovePrintToVersionTool = Tool.make("MovePrintToVersion", {
	description:
		"Move a print to another version of the plate it ran, for a print that joined the wrong version. Both ids come from ListPlateVersions or ListPrintJobs. A print joins a version by itself when it is recorded.",
	parameters: MovePrintToVersionInput,
	success: PlateVersion,
	failure: Schema.Union([PlateVersionNotFound, PrintJobNotFound, PrintOfAnotherPlate]),
})

export const PlateVersionsToolkit = Toolkit.make(
	BeginPlateVersionTool,
	ListPlateVersionsTool,
	SetPlateVersionVerdictTool,
	SetPlateVersionMeasurementsTool,
	MovePrintToVersionTool,
)

export const PlateVersionsToolHandlersLive = PlateVersionsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PlateRepository
			| PlateVersionRepository
			| PrintJobRepository
			| QueueRepository
			| RunningPrintRepository
			| Transactor
			| IdGenerator
		>()

		return {
			BeginPlateVersion: (input) =>
				beginPlateVersion(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListPlateVersions: (input) =>
				listPlateVersions(input).pipe(
					Effect.map((versions) => ({ versions })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			SetPlateVersionVerdict: (input) =>
				setPlateVersionVerdict(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			SetPlateVersionMeasurements: (input) =>
				setPlateVersionMeasurements(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			MovePrintToVersion: (input) =>
				movePrintToVersion(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
