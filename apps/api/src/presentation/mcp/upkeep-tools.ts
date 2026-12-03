import { Effect, Option, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	CreateUpkeepTaskInput,
	createUpkeepTask,
} from "../../application/use-case/create-upkeep-task"
import { getUpkeep } from "../../application/use-case/get-upkeep"
import {
	AssistantUpkeepDoneInput,
	markUpkeepDone,
} from "../../application/use-case/mark-upkeep-done"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { Failure } from "../../domain/models/failure"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { UpkeepLogEntry, UpkeepOverview, UpkeepTaskId } from "../../domain/models/upkeep"
import {
	UpkeepIntervalNeedsSource,
	UpkeepOwnerMissing,
	UpkeepTaskNotFound,
} from "../../domain/models/upkeep-errors"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import type { UpkeepRepository } from "../../domain/repositories/upkeep-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const GetUpkeepTool = Tool.make("GetUpkeep", {
	description:
		"Read the upkeep reminders, to answer what maintenance is due. Returns the printer's print minutes (with its baseline), every task with its owner (printer, a nozzle or a build plate), its interval in print hours, the minutes since it was last done and its state: ok, due or noInterval, and the latest log entries. Hours are counted from recorded print minutes, failed and cancelled runs included, and are a lower bound when runsWithoutMinutes is above zero. A task without an interval never turns due.",
	success: UpkeepOverview,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const CreateUpkeepTaskTool = Tool.make("CreateUpkeepTask", {
	description:
		"Add an upkeep reminder for the printer, one nozzle or one build plate. Give an interval in print hours only with its source, and never invent an interval: the maker's page, another named source or the owner's approval is the source. Without an interval the task is only a reminder with a last done time. Returns the new task's id.",
	parameters: CreateUpkeepTaskInput,
	success: Schema.Struct({ id: UpkeepTaskId }),
	failure: Failure,
})

const MarkUpkeepDoneTool = Tool.make("MarkUpkeepDone", {
	description:
		"Record that an upkeep task was done, found by its id from GetUpkeep. Say what was done in comment, and your name in doneBy. The task's hours restart at zero. It never acts on the printer: it only writes the log entry.",
	parameters: AssistantUpkeepDoneInput,
	success: UpkeepLogEntry,
	failure: Failure,
})

export const UpkeepToolkit = Toolkit.make(GetUpkeepTool, CreateUpkeepTaskTool, MarkUpkeepDoneTool)

export const UpkeepToolHandlersLive = UpkeepToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| FailureLog
			| UpkeepRepository
			| PrintJobRepository
			| NozzleRepository
			| BedRepository
			| SettingRepository
			| IdGenerator
		>()

		return {
			GetUpkeep: () => getUpkeep.pipe(answerTool(services)),
			CreateUpkeepTask: (input) =>
				createUpkeepTask(input).pipe(
					Effect.map((id) => ({ id })),
					answerTool(services),
				),
			MarkUpkeepDone: (input) =>
				markUpkeepDone({ ...input, comment: Option.some(input.comment) }).pipe(
					answerTool(services),
				),
		}
	}),
)
