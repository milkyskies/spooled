import { Context, Data, type Effect, type Option } from "effect"
import type { PrintFile } from "../models/finished-print"
import type { LayerFeed } from "../models/layer-feed"
import type { SlicedFilament } from "../models/sliced-filament"

export class SliceUnavailable extends Data.TaggedError("SliceUnavailable")<{
	// "plate-in-doubt" means a file was read and does not show which of its plates ran, or that the printed one is among them. "unread" says nothing about the plate.
	readonly kind: "unread" | "plate-in-doubt"
	readonly reason: string
}> {}

export type SlicedFilaments = {
	readonly filaments: ReadonlyArray<SlicedFilament>
	// The name of the kept file when the printer's own copy could not be read and the filaments come from the copy the plate had at the start.
	readonly keptFile: Option.Option<string>
}

export class PrinterFiles extends Context.Service<
	PrinterFiles,
	{
		// The filaments of the plate that was printed, read from the sliced file on the printer. The start of the print picks the copy kept for the plate when the printer's cannot be read.
		readonly slicedFilaments: (
			file: PrintFile,
			startedAt: Date,
		) => Effect.Effect<SlicedFilaments, SliceUnavailable>
		// The filament each layer of the printed plate pushes, read from the G-code in the same file. It is large, so only a print that stopped asks for it.
		readonly slicedLayers: (
			file: PrintFile,
			startedAt: Date,
		) => Effect.Effect<LayerFeed, SliceUnavailable>
	}
>()("PrinterFiles") {}
