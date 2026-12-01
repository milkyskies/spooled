import { Schema } from "effect"

export const AlertId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("AlertId"))
export type AlertId = typeof AlertId.Type
