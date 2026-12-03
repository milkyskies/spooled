import { Schema } from "effect"
import { BedType } from "../../domain/models/bed"
import { NozzlePosition } from "../../domain/models/fitted-position"
import { NozzleDiameterMm } from "../../domain/models/nozzle"
import { PlateFilament } from "../../domain/models/plate"
import { SliceReport } from "../../domain/models/plate-slice"
import { PrintMinutes, Quantity } from "../../domain/models/print-job"
import { PrintTemperatures } from "../../domain/models/print-temperatures"
import { FilamentKey, Name, PositiveGrams, Sku } from "../../domain/models/values"

const PlateOutputLine = Schema.Struct({
	productSku: Sku.annotate({ description: "The SKU of a product this plate prints." }),
	quantity: Quantity.annotate({
		description:
			"How many items of the product one run prints. For a product made from several plates, how many items this plate's parts are enough for, the same on every plate of the same way.",
	}),
	way: Schema.optionalKey(
		Schema.Int.check(Schema.isGreaterThan(0)).annotate({
			description:
				"Which way of making the product this plate belongs to, 1 when left out. Plates with the same way make the product together. A plate of another way is an alternative: the product can come from either. The lowest way is planned first.",
		}),
	),
})
export type PlateOutputLine = typeof PlateOutputLine.Type

export const PlateNameInput = Name.annotate({
	description:
		"The plate name in fab/projects/<slug>/plates.toml, which is also the name the printer reports.",
})

export const PlateMinutesInput = PrintMinutes.annotate({
	description: "The slicer's estimate for one run, in minutes.",
})

export const PlateNozzleDiameterInput = NozzleDiameterMm.annotate({
	description:
		"The nozzle diameter in mm the plate was sliced for: 0.2, 0.4, 0.6 or 0.8. Null means it is unknown.",
})

export const PlateBedTypeInput = BedType.annotate({
	description:
		"The build plate type the plate was sliced for, as Bambu Studio's exact curr_bed_type text. Null means it is unknown.",
})

export const PlateSliceInput = SliceReport.annotate({
	description:
		"Whether the finished slice is current. current true takes an empty changed list. current false takes the names of what changed since the slice. spooled records when it received this.",
})

export const PlateOutputsInput = Schema.Array(PlateOutputLine)
	.annotate({
		description:
			"What one run prints, each SKU once. A product made from several plates is listed on every one of them.",
	})
	.check(
		Schema.makeFilter(
			(lines: ReadonlyArray<PlateOutputLine>) =>
				new Set(lines.map((line) => line.productSku)).size === lines.length,
			{ expected: "each product SKU listed once" },
		),
	)

const PlateFilamentLine = Schema.Struct({
	...PlateFilament.fields,
	filamentKey: FilamentKey.annotate({ description: "The key of a recorded filament." }),
	grams: PositiveGrams.annotate({
		description: "The slicer's estimate of what one run uses of it, in grams.",
	}),
	temperatures: Schema.OptionFromOptionalNullOr(
		PrintTemperatures.annotate({
			description:
				"The temperatures the filament prints with, read from the finished slice. Leave out or pass null when unknown.",
		}),
	),
	position: Schema.OptionFromOptionalNullOr(
		NozzlePosition.annotate({
			description:
				"The nozzle the filament prints from, read from the finished slice's filament_map. Leave out or pass null when unknown, which keeps the plate from being ready.",
		}),
	),
})
export type PlateFilamentLine = typeof PlateFilamentLine.Type

export const PlateFilamentsInput = Schema.Array(PlateFilamentLine)
	.annotate({
		description:
			"The slicer's estimate of the filament one run uses, each key once. An empty list means the estimate is not known yet.",
	})
	.check(
		Schema.makeFilter(
			(lines: ReadonlyArray<PlateFilamentLine>) =>
				new Set(lines.map((line) => line.filamentKey)).size === lines.length,
			{ expected: "each filament key listed once" },
		),
	)
