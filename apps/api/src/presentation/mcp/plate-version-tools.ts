import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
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
import { Failure } from "../../domain/models/failure"
import { PlateVersion } from "../../domain/models/plate-version"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PlateVersionRepository } from "../../domain/repositories/plate-version-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { RunningPrintRepository } from "../../domain/repositories/running-print-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const ListPlateVersionsTool = Tool.make("ListPlateVersions", {
	description:
		"Read a plate's versions, newest first, by the plate's id from ListPlates: each with its number, the hash of the model that began it, the fab commit that made it and that commit's subject, its sliced files, the owner's verdict and reason, its measurements and the ids of its prints. Read this before changing a plate, including the versions that failed and why. Versions are made only by the slice upload. spooled reads the model from the uploaded sliced file: a new model begins the next version, and a new slice of the same model joins the newest version as a settings change. Moving or turning a part on the plate in Studio is a settings change; a part laid down another way in fab changes the mesh and begins a version. To print a version again, pass its id as versionId to AddQueueEntry.",
	parameters: ListPlateVersionsInput,
	success: Schema.Struct({ versions: Schema.Array(PlateVersion) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const SetPlateVersionVerdictTool = Tool.make("SetPlateVersionVerdict", {
	description:
		"Write down the owner's verdict on one plate version: untested, works, works-with-changes or failed, with a reason. The verdict is about the version, not about a print: a print can succeed and its version still fail. Write only a verdict the owner has said, never one guessed from a photo or a measurement. A version with no print yet accepts a verdict.",
	parameters: SetPlateVersionVerdictInput,
	success: PlateVersion,
	failure: Failure,
})

const SetPlateVersionMeasurementsTool = Tool.make("SetPlateVersionMeasurements", {
	description:
		'Replace the measurements of one plate version with the list given: each a name, the size designed and the size measured in mm, and an optional note such as "unreliable, the walls moved".',
	parameters: SetPlateVersionMeasurementsInput,
	success: PlateVersion,
	failure: Failure,
})

const MovePrintToVersionTool = Tool.make("MovePrintToVersion", {
	description:
		"Move a print to another version of the plate it ran, for a print that joined the wrong version. Both ids come from ListPlateVersions or ListPrintJobs. A print joins a version by itself when it is recorded.",
	parameters: MovePrintToVersionInput,
	success: PlateVersion,
	failure: Failure,
})

export const PlateVersionsToolkit = Toolkit.make(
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
			ListPlateVersions: (input) =>
				listPlateVersions(input).pipe(
					Effect.map((versions) => ({ versions })),
					answerTool(services),
				),
			SetPlateVersionVerdict: (input) => setPlateVersionVerdict(input).pipe(answerTool(services)),
			SetPlateVersionMeasurements: (input) =>
				setPlateVersionMeasurements(input).pipe(answerTool(services)),
			MovePrintToVersion: (input) => movePrintToVersion(input).pipe(answerTool(services)),
		}
	}),
)
