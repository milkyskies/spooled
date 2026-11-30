import type { Option } from "effect"
import type { NozzlePosition } from "./fitted-position"

// A field the message omits keeps its stored value, and None is a field the printer reports as blank.
export type NozzleReport = {
	readonly position: NozzlePosition
	readonly diameterMm?: Option.Option<number>
	readonly type?: Option.Option<string>
	readonly serial?: Option.Option<string>
	readonly wear?: Option.Option<number>
}

// What one message from the printer says about its nozzles and its build plate.
export type FittedReport = {
	readonly nozzles: ReadonlyArray<NozzleReport>
	readonly bedId?: Option.Option<string>
}
