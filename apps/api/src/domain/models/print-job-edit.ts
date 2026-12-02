import { Schema } from "effect"
import {
	GramsEstimate,
	PrintJobDetail,
	PrintMinutes,
	PrintOutcome,
	PrintPurpose,
	Quantity,
} from "./print-job"
import { PrintJobId } from "./print-job-id"
import { ProductId } from "./product"
import { SpoolId } from "./spool"
import { MovementQuantity } from "./stock"
import { BedKey, Grams, NozzleKey, PositiveGrams, Sku } from "./values"

export const PrintJobEditId = Schema.String.check(Schema.isUUID()).pipe(
	Schema.brand("PrintJobEditId"),
)
export type PrintJobEditId = typeof PrintJobEditId.Type

export const PrintJobItem = Schema.Struct({
	productId: ProductId,
	productSku: Sku,
	quantity: Quantity,
})

const changed = <const Field extends string, S extends Schema.Top>(field: Field, value: S) =>
	Schema.Struct({ field: Schema.Literal(field), from: value, to: value })

// A history is stored as JSON, so every value here has to survive being written out and read back.
export const PrintJobFieldChange = Schema.Union([
	changed("outcome", PrintOutcome),
	changed("purpose", PrintPurpose),
	changed("startedAt", Schema.DateFromString),
	changed("finishedAt", Schema.OptionFromNullOr(Schema.DateFromString)),
	changed("minutes", Schema.OptionFromNullOr(PrintMinutes)),
	changed("notes", Schema.OptionFromNullOr(Schema.String)),
	changed("failureReason", Schema.OptionFromNullOr(Schema.String)),
	changed("leftNozzle", Schema.OptionFromNullOr(NozzleKey)),
	changed("rightNozzle", Schema.OptionFromNullOr(NozzleKey)),
	changed("bed", Schema.OptionFromNullOr(BedKey)),
	changed("needsReview", Schema.Boolean),
	changed("gramsEstimate", Schema.OptionFromNullOr(GramsEstimate)),
	// The finished items of the print. A changed result records them even when there are none, so changing it back can restore them.
	changed("items", Schema.Array(PrintJobItem)),
	// Null means the print did not use the spool.
	Schema.Struct({
		field: Schema.Literal("grams"),
		spoolId: SpoolId,
		from: Schema.OptionFromNullOr(PositiveGrams),
		to: Schema.OptionFromNullOr(PositiveGrams),
	}),
])
export type PrintJobFieldChange = typeof PrintJobFieldChange.Type

export const SpoolWeightChange = Schema.Struct({
	spoolId: SpoolId,
	fromGrams: Grams,
	toGrams: Grams,
})
export type SpoolWeightChange = typeof SpoolWeightChange.Type

export const PrintStockChange = Schema.Struct({
	productSku: Sku,
	quantity: MovementQuantity,
})
export type PrintStockChange = typeof PrintStockChange.Type

export const PrintJobNotice = Schema.Union([
	// The spool had less than the correction takes, so its weight stopped at 0.
	Schema.TaggedStruct("SpoolFloored", { spoolId: SpoolId, missingGrams: PositiveGrams }),
	// Giving the grams back would have passed the weight of a full spool.
	Schema.TaggedStruct("SpoolCappedAtFull", { spoolId: SpoolId, droppedGrams: PositiveGrams }),
	Schema.TaggedStruct("SpoolDeleted", { spoolId: SpoolId }),
	Schema.TaggedStruct("SpoolWeightsKept", {}),
	// The result changed, and any queue entry this print finished or failed stays as it is.
	Schema.TaggedStruct("QueueUnchanged", {}),
	// The print is now successful and spooled knows of no finished items for it, so stock did not change.
	Schema.TaggedStruct("ItemsUnknown", {}),
	// The finished items of a product made from several plates follow the complete sets, so some moved to or from another run of the set.
	Schema.TaggedStruct("ItemsMoved", { productSkus: Schema.Array(Sku) }),
]).annotate({
	description:
		"What the correction did not do, or did only partly. SpoolFloored: the spool stopped at 0 g. SpoolCappedAtFull: the spool stopped at its full weight. SpoolDeleted: the spool is gone, so only the print changed. SpoolWeightsKept: the spool weights were left alone as asked. QueueUnchanged: the print queue was not touched. ItemsUnknown: no finished items are known, so no stock was added. ItemsMoved: items of a product made from several plates moved between runs of its set, because the complete sets changed.",
})
export type PrintJobNotice = typeof PrintJobNotice.Type

// One saved correction of a print: who made it, what changed, and what followed from it.
export class PrintJobEdit extends Schema.Class<PrintJobEdit>("PrintJobEdit")({
	id: PrintJobEditId,
	printJobId: PrintJobId,
	actor: Schema.String,
	at: Schema.Date,
	changes: Schema.Array(PrintJobFieldChange),
	spoolWeights: Schema.Array(SpoolWeightChange),
	stock: Schema.Array(PrintStockChange),
	notices: Schema.Array(PrintJobNotice),
}) {}

export class CorrectedPrintJob extends PrintJobDetail.extend<CorrectedPrintJob>(
	"CorrectedPrintJob",
)({
	// Null when everything sent was already so, and nothing was written.
	edit: Schema.OptionFromNullOr(PrintJobEdit),
}) {}
