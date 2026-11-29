import { Schema } from "effect"

// Lives apart from the plate model because print jobs and plates refer to each other.
export const PlateId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PlateId"))
export type PlateId = typeof PlateId.Type
