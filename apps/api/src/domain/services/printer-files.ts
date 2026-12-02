import { Context, Data, type Effect } from "effect"
import type { PrintFile } from "../models/finished-print"
import type { SlicedFilament } from "../models/sliced-filament"

export class SliceUnavailable extends Data.TaggedError("SliceUnavailable")<{
	// "plate-in-doubt" means a file was read and does not show which of its plates ran, or that the printed one is among them. "unread" says nothing about the plate.
	readonly kind: "unread" | "plate-in-doubt"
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
