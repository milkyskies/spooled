import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { Plate, PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { PrintJobOutput } from "../models/print-job"
import type { DbError } from "./db-error"

export type NewPlate = Pick<Plate, "id" | "designId" | "name" | "minutes" | "notes">

export type NewPlateOutput = Pick<PrintJobOutput, "productId" | "quantity">

export type PlateFilter = {
	readonly designId?: DesignId
	readonly name?: string
}

export class PlateRepository extends Context.Service<
	PlateRepository,
	{
		// Ordered by design slug, then plate name.
		readonly findAll: (filter: PlateFilter) => Effect.Effect<ReadonlyArray<PlateRecord>, DbError>
		readonly findById: (id: PlateId) => Effect.Effect<Option.Option<PlateRecord>, DbError>
		// False means the design already has a plate of that name, and nothing was written.
		readonly insert: (
			plate: NewPlate,
			outputs: ReadonlyArray<NewPlateOutput>,
		) => Effect.Effect<boolean, DbError>
	}
>()("PlateRepository") {}
