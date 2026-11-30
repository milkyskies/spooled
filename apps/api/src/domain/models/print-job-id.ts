import { Schema } from "effect"

// Lives apart from the print job model because filaments refer to print jobs, and print jobs to filaments through their spools.
export const PrintJobId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PrintJobId"))
export type PrintJobId = typeof PrintJobId.Type
