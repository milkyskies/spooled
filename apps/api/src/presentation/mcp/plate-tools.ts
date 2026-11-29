import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { ListPlatesInput, listPlates } from "../../application/use-case/list-plates"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import { PlateRecord } from "../../domain/models/plate"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { ProductNotFound } from "../../domain/models/product-not-found"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreatePlateTool = Tool.make("CreatePlate", {
	description:
		"Record one build plate of a design, from its plates.toml: the plate name, the slicer's minutes and what one run prints by product SKU. A product made from several plates is listed on every one of them with the same quantity, and an item counts as finished only when each of those plates has been printed. A product can have only one such set of plates, so do not record alternative plates for the same product. A plate cannot be changed afterwards.",
	parameters: CreatePlateInput,
	success: PlateRecord,
	failure: Schema.Union([
		DesignNotFound,
		ProductNotFound,
		DuplicatePlateName,
		PlateSetQuantityMismatch,
	]),
})

const ListPlatesTool = Tool.make("ListPlates", {
	description:
		"Read the recorded plates with their ids, design slugs, names, minutes and what one run prints. Filter by design slug.",
	parameters: ListPlatesInput,
	success: Schema.Struct({ plates: Schema.Array(PlateRecord) }),
	failure: DesignNotFound,
}).annotate(Tool.Readonly, true)

export const PlatesToolkit = Toolkit.make(CreatePlateTool, ListPlatesTool)

export const PlatesToolHandlersLive = PlatesToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| DesignRepository
			| ProductRepository
			| PlateRepository
			| QueueRepository
			| Transactor
			| IdGenerator
		>()

		return {
			CreatePlate: (input) =>
				createPlate(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListPlates: (input) =>
				listPlates(input).pipe(
					Effect.map((plates) => ({ plates })),
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
		}
	}),
)
