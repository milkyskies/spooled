import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { getFitted } from "../../application/use-case/get-fitted"
import { SetFittedInput, setFitted } from "../../application/use-case/set-fitted"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { BedRetired } from "../../domain/models/bed-retired"
import { Failure } from "../../domain/models/failure"
import { Fitted } from "../../domain/models/fitted"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleRetired } from "../../domain/models/nozzle-retired"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FailureLog } from "../../domain/services/failure-log"
import { answerTool } from "./tool-failure"

const GetFittedTool = Tool.make("GetFitted", {
	description:
		"Read what is on the printer now: the left nozzle (direct drive), the right nozzle (bowden) and the removable build plate, each beside what the printer last reported. An assignment of asked means several recorded items agree with the report: ask the owner, offering candidateKeys, then answer with SetFitted. contradicted true means the printer reports something else than what is recorded as fitted: tell the owner, with the mismatches. When a print starts, spooled saves the plate code or nozzle serial the printer reports on the item chosen with SetFitted that has none yet, and never replaces a saved one. A reported code whose meaning is unknown is shown as it was reported.",
	success: Fitted,
	failure: Failure,
}).annotate(Tool.Readonly, true)

const SetFittedTool = Tool.make("SetFitted", {
	description:
		"Record which nozzle or build plate is now in one position of the printer, or that the position is empty, when the owner says so. The choice stays until the printer reports something that contradicts it. A nozzle that does not fit the side and a retired item are refused. Returns everything that is fitted.",
	parameters: SetFittedInput,
	success: Fitted,
	failure: Failure,
})

export const FittedToolkit = Toolkit.make(GetFittedTool, SetFittedTool)

export const FittedToolHandlersLive = FittedToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | FittedRepository | NozzleRepository | BedRepository | Transactor
		>()

		return {
			GetFitted: () => getFitted().pipe(answerTool(services)),
			SetFitted: (input) => setFitted(input).pipe(answerTool(services)),
		}
	}),
)
