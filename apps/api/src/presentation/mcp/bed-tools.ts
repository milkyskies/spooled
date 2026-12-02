import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreateBedInput, createBed } from "../../application/use-case/create-bed"
import { listBeds } from "../../application/use-case/list-beds"
import { UpdateBedInput, updateBed } from "../../application/use-case/update-bed"
import { Bed } from "../../domain/models/bed"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { DuplicateBedKey } from "../../domain/models/duplicate-bed-key"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const ListBedsTool = Tool.make("ListBeds", {
	description:
		"Read the removable build plates the owner has, called beds here because a plate is one print job's layout: key, name, Bambu Studio's build plate type and the plate id the printer reports. A retired one has a retiredAt and is listed last. GetFitted says which one is on the printer now.",
	success: Schema.Struct({ beds: Schema.Array(Bed) }),
}).annotate(Tool.Readonly, true)

const CreateBedTool = Tool.make("CreateBed", {
	description:
		"Record one removable build plate the owner has. Record only one the owner named, never one guessed from what the printer reports. Leave reportedId out unless the owner gives it, because spooled saves it by itself when a print starts on the build plate chosen with SetFitted. When two build plates have the same plate id, the owner is asked which one is on the printer. For the layout of a print job use CreatePlate.",
	parameters: CreateBedInput,
	success: Bed,
	failure: Schema.Union([DuplicateBedKey, WorkshopItemNotFound]),
})

const UpdateBedTool = Tool.make("UpdateBed", {
	description:
		"Change one removable build plate, found by its key. Only the fields you pass change. A build plate is never deleted: when it is worn out, lost or sold, set retiredAt, which also takes it off the printer.",
	parameters: UpdateBedInput,
	success: Bed,
	failure: Schema.Union([BedNotFound, WorkshopItemNotFound]),
})

export const BedsToolkit = Toolkit.make(ListBedsTool, CreateBedTool, UpdateBedTool)

export const BedsToolHandlersLive = BedsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			BedRepository | FittedRepository | Transactor | IdGenerator
		>()

		return {
			ListBeds: () =>
				listBeds().pipe(
					Effect.map((beds) => ({ beds })),
					Effect.provide(services),
					Effect.orDie,
				),
			CreateBed: (input) =>
				createBed(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdateBed: (input) =>
				updateBed(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
