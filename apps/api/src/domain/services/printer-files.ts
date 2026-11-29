import { Context, Data, type Effect } from "effect"
import type { PrintFile } from "../models/finished-print"
import type { SlicedFilament } from "../models/sliced-filament"

export class SliceUnavailable extends Data.TaggedError("SliceUnavailable")<{
	readonly reason: string
}> {}

export class PrinterFiles extends Context.Service<
	PrinterFiles,
	{
		// The filaments of the plate that was printed, read from the sliced file on the printer.
		readonly slicedFilaments: (
			file: PrintFile,
		) => Effect.Effect<ReadonlyArray<SlicedFilament>, SliceUnavailable>
	}
>()("PrinterFiles") {}
