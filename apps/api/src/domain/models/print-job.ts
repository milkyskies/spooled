import { Schema } from "effect"
import { DesignId } from "./design"
import { PlateId } from "./plate-id"
import { PrintSetup } from "./print-setup"
import { ProductId } from "./product"
import { SpoolId } from "./spool"
import { BedKey, FilamentKey, Name, NozzleKey, PositiveGrams, Sku, Slug, Yen } from "./values"

export const PrintJobId = Schema.String.check(Schema.isUUID()).pipe(Schema.brand("PrintJobId"))
export type PrintJobId = typeof PrintJobId.Type

export const PrintOutcome = Schema.Literals(["success", "failed", "cancelled"])
export type PrintOutcome = typeof PrintOutcome.Type

export const PrintPurpose = Schema.Literals(["stock", "personal", "test", "gift"]).annotate({
	description:
		"Why something is printed. stock: made for the business to sell. personal: something the owner keeps for themselves, such as one they call theirs. gift: given away. test: a trial print for the business, such as a fit coupon. Only the finished items of a stock print go into stock and count in a product's unit cost. The filament of personal and gift prints is reported as the owner's own prints.",
})
export type PrintPurpose = typeof PrintPurpose.Type

export const PrintSource = Schema.Literals(["manual", "printer"])
export type PrintSource = typeof PrintSource.Type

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
	reviewNote: Schema.OptionFromNullOr(Schema.String),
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

export class PrintJobRecord extends PrintJob.extend<PrintJobRecord>("PrintJobRecord")({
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
