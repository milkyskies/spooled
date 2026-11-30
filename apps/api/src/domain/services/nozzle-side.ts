import { Option } from "effect"
import type { NozzlePosition } from "../models/fitted-position"
import type { Nozzle } from "../models/nozzle"

export const fitsPosition = ({ fits }: Pick<Nozzle, "fits">, position: NozzlePosition): boolean =>
	fits === "either" || fits === (position === "left-nozzle" ? "left" : "right")

export const isFittable = (nozzle: Nozzle, position: NozzlePosition): boolean =>
	Option.isNone(nozzle.retiredAt) && fitsPosition(nozzle, position)
