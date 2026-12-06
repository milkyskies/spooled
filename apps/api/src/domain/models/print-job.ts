import { Schema } from "effect"
import { DesignId } from "./design"
import { PlateId } from "./plate-id"
import { PrintJobId } from "./print-job-id"
import { PrintSetup } from "./print-setup"
import { ProductId } from "./product"
import { SpoolId } from "./spool"
import { BedKey, FilamentKey, Name, NozzleKey, PositiveGrams, Sku, Slug, Yen } from "./values"

export const PrintOutcome = Schema.Literals(["success", "failed", "cancelled"])
export type PrintOutcome = typeof PrintOutcome.Type

export const PrintPurpose = Schema.Literals(["stock", "personal", "test", "gift"]).annotate({
	description:
		"Why something is printed. stock: made for the business to sell. personal: something the owner keeps for themselves, such as one they call theirs. gift: given away. test: a trial print for the business, such as a fit coupon. Only the finished items of a stock print go into stock and count in a product's unit cost. The filament of personal and gift prints is reported as the owner's own prints.",
})
export type PrintPurpose = typeof PrintPurpose.Type

export const PrintSource = Schema.Literals(["manual", "printer"])
export type PrintSource = typeof PrintSource.Type

export const GramsEstimate = Schema.Literals([
	"plate",
	"progress",
	"layers",
	"layer-count",
]).annotate({
	description:
		"Why the grams of a job are an estimate. plate: the printer's sliced file could not be read, so they are the slicer's grams stored on the plate when the print started, and for a print that did not succeed the share of its layers or progress. The filament flushed as the print starts is not in them. progress: the print did not succeed, so they are the share of the sliced file's grams that its progress reached. layers: the print did not succeed, so they are the filament the layers it printed push, as the sliced file's G-code lists them. layer-count: the print did not succeed and the file's layers could not be used, so they are the sliced file's grams times the share of layers printed.",
})
export type GramsEstimate = typeof GramsEstimate.Type

export const PrinterJobId = Name.pipe(Schema.brand("PrinterJobId"))
export type PrinterJobId = typeof PrinterJobId.Type

// The upper bound of both is the largest value a Postgres integer column holds.
export const PrintMinutes = Schema.Int.check(
	Schema.isBetween({ minimum: 0, maximum: 2_147_483_647 }),
)

export const Quantity = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2_147_483_647 }))

export class PrintJob extends Schema.Class<PrintJob>("PrintJob")({
	id: PrintJobId,
	startedAt: Schema.Date,
	finishedAt: Schema.OptionFromNullOr(Schema.Date),
	minutes: Schema.OptionFromNullOr(PrintMinutes),
	plate: Schema.OptionFromNullOr(Name),
	designId: Schema.OptionFromNullOr(DesignId),
	outcome: PrintOutcome,
	purpose: PrintPurpose,
	failureReason: Schema.OptionFromNullOr(Schema.String),
	notes: Schema.OptionFromNullOr(Schema.String),
	source: PrintSource,
	printerJobId: Schema.OptionFromNullOr(PrinterJobId),
	needsReview: Schema.Boolean,
	startedOutside: Schema.Boolean.annotate({
		description:
			"True for a print the printer reported that no start in spooled sent, such as one started from Studio or the printer's screen.",
	}),
	reviewNote: Schema.OptionFromNullOr(Schema.String),
	gramsEstimate: Schema.OptionFromNullOr(GramsEstimate).annotate({
		description:
			"Null means the grams are not marked as an estimate: they were read from the sliced file of a successful print, they were entered by hand, no grams were recorded, or the job was recorded before spooled kept this mark. The reviewNote says more.",
	}),
	// The plate this run printed, set only when the job's outputs were worked out from it.
	plateId: Schema.OptionFromNullOr(PlateId),
	// What was fitted when the print started.
	...PrintSetup.fields,
	createdAt: Schema.Date,
	updatedAt: Schema.Date,
}) {}

export const PrintJobFilament = Schema.Struct({
	spoolId: SpoolId,
	filamentKey: FilamentKey,
	grams: PositiveGrams,
	spoolPriceYen: Yen,
	spoolNetGrams: PositiveGrams,
})
export type PrintJobFilament = typeof PrintJobFilament.Type

export const PrintJobOutput = Schema.Struct({
	productId: ProductId,
	productSku: Sku,
	quantity: Quantity,
})
export type PrintJobOutput = typeof PrintJobOutput.Type

// One product a plate prints. A way is one way of making the product: plates with the same way make it together, and a product with two ways can come from either.
export const PlateOutput = Schema.Struct({
	...PrintJobOutput.fields,
	way: Schema.Int.check(Schema.isGreaterThan(0)).annotate({
		description:
			"Which way of making the product this plate belongs to. Plates that list the product with the same way make it together, and another way makes the same product from other plates. 1 by default.",
	}),
})
export type PlateOutput = typeof PlateOutput.Type

// What is known of a print that no start in spooled sent: it joined a plate version, its file was kept but holds a model on no plate, or no file was kept.
export const OutsideStart = Schema.Literals(["from-version", "not-from-plate", "no-file"])
export type OutsideStart = typeof OutsideStart.Type

export class PrintJobRecord extends PrintJob.extend<PrintJobRecord>("PrintJobRecord")({
	outsideStart: Schema.OptionFromNullOr(OutsideStart).annotate({
		description:
			"Null for a print that a start in spooled sent. For one started outside spooled: from-version when it joined a plate version, not-from-plate when its file was kept but its model is on no plate, no-file when no file was kept.",
	}),
	designSlug: Schema.OptionFromNullOr(Slug),
	leftNozzleKey: Schema.OptionFromNullOr(NozzleKey),
	rightNozzleKey: Schema.OptionFromNullOr(NozzleKey),
	bedKey: Schema.OptionFromNullOr(BedKey),
	filaments: Schema.Array(PrintJobFilament),
	outputs: Schema.Array(PrintJobOutput),
	// What one run of that plate prints, which decides how the job's cost is split. Empty without a plateId.
	plateOutputs: Schema.Array(PrintJobOutput),
}) {}

export class PrintJobDetail extends PrintJobRecord.extend<PrintJobDetail>("PrintJobDetail")({
	filamentCostYen: Yen,
	// Null when the job has no recorded minutes, and the total then counts filament alone.
	electricityCostYen: Schema.OptionFromNullOr(Yen),
	totalCostYen: Yen,
}) {}
