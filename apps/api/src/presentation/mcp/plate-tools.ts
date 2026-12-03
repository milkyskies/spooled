import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { CreatePlateInput, createPlate } from "../../application/use-case/create-plate"
import { DeletePlateInput, deletePlate } from "../../application/use-case/delete-plate"
import {
	ListPlateSlicedFilesInput,
	listPlateSlicedFiles,
} from "../../application/use-case/list-plate-sliced-files"
import { ListPlatesInput, listPlates } from "../../application/use-case/list-plates"
import { UpdatePlateInput, updatePlate } from "../../application/use-case/update-plate"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { ListedPlate, PlateRecord } from "../../domain/models/plate"
import { PlateHasPrintJobs } from "../../domain/models/plate-has-print-jobs"
import { PlateInUse } from "../../domain/models/plate-in-use"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { SlicedFileInfo } from "../../domain/models/sliced-file"
import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { DesignRepository } from "../../domain/repositories/design-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PlateRepository } from "../../domain/repositories/plate-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { ProductRepository } from "../../domain/repositories/product-repository"
import type { QueueRepository } from "../../domain/repositories/queue-repository"
import type { SlicedFileRepository } from "../../domain/repositories/sliced-file-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { TaskRepository } from "../../domain/repositories/task-repository"
import type { Transactor } from "../../domain/repositories/transactor"
import type { IdGenerator } from "../../domain/services/id-generator"

const CreatePlateTool = Tool.make("CreatePlate", {
	description:
		"Record one plate of a design, the layout one print job prints, from its plates.toml: the plate name, the slicer's minutes and grams by filament key, the nozzle diameter and build plate type it was sliced for, and what one run prints by product SKU. slice says whether the finished slice is current, and each filament line takes the temperatures read from that slice and the nozzle it prints from, as position from the slice's filament_map. Leave either out when it is not known, which keeps the plate from being ready to print. A product made from several plates is listed on every one of them with the same quantity, and an item counts as finished only when each of those plates has been printed. A product can have only one such set of plates, so do not record alternative plates for the same product. Use UpdatePlate to change it and DeletePlate to remove one that was never used.",
	parameters: CreatePlateInput,
	success: PlateRecord,
	failure: Schema.Union([
		DesignNotFound,
		ProductNotFound,
		FilamentNotFound,
		DuplicatePlateName,
		PlateSetQuantityMismatch,
	]),
})

const UpdatePlateTool = Tool.make("UpdatePlate", {
	description:
		"Change one plate, the layout one print job prints, found by its id from ListPlates: its name, the slicer's minutes, notes, the nozzle diameter and build plate type it was sliced for, the slicer's grams, temperatures and nozzle position by filament key, whether the finished slice is current, or what one run prints. Only the fields you pass change, and a list you pass replaces the whole stored list, temperatures included. What a plate prints is fixed once it has been printed, because changing it would rewrite what those prints cost. Stock already counted never changes.",
	parameters: UpdatePlateInput,
	success: PlateRecord,
	failure: Schema.Union([
		PlateNotFound,
		ProductNotFound,
		FilamentNotFound,
		DuplicatePlateName,
		PlateSetQuantityMismatch,
		PlateHasPrintJobs,
	]),
})

const DeletePlateTool = Tool.make("DeletePlate", {
	description:
		"Remove one plate, the layout one print job prints, for good, found by its id from ListPlates. Only a plate that no print job and no queue entry uses, finished and cancelled entries included, can be removed. Tasks that were needed before it no longer list it. Returns the removed plate.",
	parameters: DeletePlateInput,
	success: PlateRecord,
	failure: Schema.Union([PlateNotFound, PlateInUse]),
})

const ListPlatesTool = Tool.make("ListPlates", {
	description:
		"Read the recorded plates with their ids, design slugs, names, minutes, the setup they were sliced for, the slice report, estimated grams and temperatures by filament key, what one run prints, and readiness. readiness.ready is true when every check passes, and each check that fails or is unknown says why in detail, so tell the owner. Filter by design slug.",
	parameters: ListPlatesInput,
	success: Schema.Struct({ plates: Schema.Array(ListedPlate) }),
	failure: DesignNotFound,
}).annotate(Tool.Readonly, true)

const ListPlateSlicedFilesTool = Tool.make("ListPlateSlicedFiles", {
	description:
		"Read the sliced files kept for one plate, found by its id from ListPlates, the latest first: id, file name, size, fingerprint of its layers and when it was first stored. A file is kept when the owner or the slicing script uploads it, and each print started after that is linked to the file its plate had. The file itself is not returned.",
	parameters: ListPlateSlicedFilesInput,
	success: Schema.Struct({ files: Schema.Array(SlicedFileInfo) }),
	failure: PlateNotFound,
}).annotate(Tool.Readonly, true)

export const PlatesToolkit = Toolkit.make(
	CreatePlateTool,
	UpdatePlateTool,
	DeletePlateTool,
	ListPlatesTool,
	ListPlateSlicedFilesTool,
)

export const PlatesToolHandlersLive = PlatesToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			| PrinterSlotRepository
			| DesignRepository
			| ProductRepository
			| FilamentRepository
			| PlateRepository
			| QueueRepository
			| FittedRepository
			| NozzleRepository
			| BedRepository
			| SpoolRepository
			| TaskRepository
			| SlicedFileRepository
			| Transactor
			| IdGenerator
		>()

		return {
			CreatePlate: (input) =>
				createPlate(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			UpdatePlate: (input) =>
				updatePlate(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			DeletePlate: (input) =>
				deletePlate(input).pipe(
					Effect.catchTag("DbError", (error) => Effect.die(error)),
					Effect.provide(services),
				),
			ListPlateSlicedFiles: (input) =>
				listPlateSlicedFiles(input).pipe(
					Effect.map((files) => ({ files })),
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
