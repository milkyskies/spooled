import { Schema } from "effect"

export const NozzlePosition = Schema.Literals(["left-nozzle", "right-nozzle"])
export type NozzlePosition = typeof NozzlePosition.Type

export const FittedPosition = Schema.Literals(["left-nozzle", "right-nozzle", "bed"])
export type FittedPosition = typeof FittedPosition.Type
