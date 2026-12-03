import { Context, type Effect, type Option } from "effect"
import type { DesignId } from "../models/design"
import type { FilamentId } from "../models/filament"
import type { Plate, PlateFilament, PlateRecord } from "../models/plate"
import type { PlateId } from "../models/plate-id"
import type { SliceReport } from "../models/plate-slice"
import type { PlateOutput } from "../models/print-job"
import type { DbError } from "./db-error"

export type NewPlate = Pick<
	Plate,
	"id" | "designId" | "name" | "minutes" | "notes" | "nozzleDiameterMm" | "bedType"
> & {
	// The store stamps the time it received the report.
	readonly slice: Option.Option<SliceReport>
}

export type NewPlateOutput = Pick<PlateOutput, "productId" | "quantity" | "way">

export type NewPlateFilament = Pick<PlateFilament, "grams" | "temperatures" | "position"> & {
	readonly filamentId: FilamentId
}

// An absent key keeps the stored value. A list replaces the stored one.
export type PlatePatch = Partial<
	Pick<Plate, "name" | "minutes" | "notes" | "nozzleDiameterMm" | "bedType">
> & {
	readonly slice?: SliceReport
	readonly outputs?: ReadonlyArray<NewPlateOutput>
	readonly filaments?: ReadonlyArray<NewPlateFilament>
}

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
			filaments: ReadonlyArray<NewPlateFilament>,
		) => Effect.Effect<boolean, DbError>
		readonly update: (id: PlateId, patch: PlatePatch) => Effect.Effect<void, DbError>
		readonly remove: (id: PlateId) => Effect.Effect<void, DbError>
		// A run that was lost or recorded with its own outputs names its plate without pointing at it, and counts here too.
		readonly hasPrintJobs: (plate: PlateRecord) => Effect.Effect<boolean, DbError>
		// Entries of every status, finished and cancelled ones included.
		readonly hasQueueEntries: (id: PlateId) => Effect.Effect<boolean, DbError>
	}
>()("PlateRepository") {}
