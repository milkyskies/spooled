import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateNozzleInput, createNozzle } from "../../application/use-case/create-nozzle"
import { listNozzles } from "../../application/use-case/list-nozzles"
import { UpdateNozzleInput, updateNozzle } from "../../application/use-case/update-nozzle"
import { DuplicateNozzleKey } from "../../domain/models/duplicate-nozzle-key"
import { DuplicateNozzleSerial } from "../../domain/models/duplicate-nozzle-serial"
import { Failure } from "../../domain/models/failure"
import { Nozzle } from "../../domain/models/nozzle"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const ListNozzlesTool = Tool.make("ListNozzles", {
	description:
		"Read the nozzles the owner has for the printer: key, name, diameter in mm, flow, material, which side they fit and the serial the printer reports. A retired nozzle has a retiredAt and is listed last. GetFitted says which ones are on the printer now.",
	success: Schema.Struct({ nozzles: Schema.Array(Nozzle) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

const CreateNozzleTool = Tool.make("CreateNozzle", {
	description:
		"Record one nozzle the owner has. Record only a nozzle the owner named, never one guessed from what the printer reports. Leave serial out unless the owner gives it, because spooled saves it by itself when a print starts on the nozzle chosen with SetFitted. A position whose report agrees with this nozzle alone is then filled with it.",
	parameters: CreateNozzleInput,
	success: Nozzle,
	failure: Failure,
})

const UpdateNozzleTool = Tool.make("UpdateNozzle", {
	description:
		"Change one nozzle, found by its key. Only the fields you pass change. A nozzle is never deleted: when it is worn out, lost or sold, set retiredAt, which also takes it off the printer.",
	parameters: UpdateNozzleInput,
	success: Nozzle,
	failure: Failure,
})

export const NozzlesToolkit = Toolkit.make(ListNozzlesTool, CreateNozzleTool, UpdateNozzleTool)

export const NozzlesToolHandlersLive = NozzlesToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | NozzleRepository | FittedRepository | Transactor | IdGenerator
		>()

		return {
			ListNozzles: () =>
				listNozzles().pipe(
					Effect.map((nozzles) => ({ nozzles })),
					answerTool(services),
				),
			CreateNozzle: (input) => createNozzle(input).pipe(answerTool(services)),
			UpdateNozzle: (input) => updateNozzle(input).pipe(answerTool(services)),
		}
	}),
)
