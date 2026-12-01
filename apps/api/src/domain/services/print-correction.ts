import { Array as Arr, Equal, Option } from "effect"
import type { PrintJobFilament, PrintJobRecord } from "../models/print-job"
import type {
	PrintJobEdit,
	PrintJobFieldChange,
	PrintJobNotice,
	SpoolWeightChange,
} from "../models/print-job-edit"
import type { ProductId } from "../models/product"
import type { Spool, SpoolId } from "../models/spool"
import type { ProductStock } from "../models/stock"
import type { StockShortage } from "../models/stock-already-gone"
import { Grams, PositiveGrams } from "../models/values"

type Usage = Pick<PrintJobFilament, "spoolId" | "grams">

// What a correction can change about a print, apart from its finished items.
export type CorrectablePrint = Pick<
	PrintJobRecord,
	| "outcome"
	| "purpose"
	| "startedAt"
	| "finishedAt"
	| "minutes"
	| "notes"
	| "failureReason"
	| "needsReview"
	| "leftNozzleId"
	| "rightNozzleId"
	| "bedId"
	| "leftNozzleKey"
	| "rightNozzleKey"
	| "bedKey"
> & { readonly filaments: ReadonlyArray<Usage> }

// Grams are counted in whole hundredths, which is what the database stores, so a spool moves by exactly what the print records.
const toHundredths = (grams: number) => Math.round(grams * 100)

export const storedGrams = (grams: number) => PositiveGrams.make(toHundredths(grams) / 100)

export type GramsMoved = {
	readonly spoolId: SpoolId
	readonly from: Option.Option<Usage["grams"]>
	readonly to: Option.Option<Usage["grams"]>
	// Positive takes more off the spool and negative gives grams back.
	readonly takenGrams: number
}

const gramsOn = (usages: ReadonlyArray<Usage>, spoolId: SpoolId) =>
	Arr.findFirst(usages, (usage) => usage.spoolId === spoolId).pipe(Option.map(({ grams }) => grams))

const orZero = (grams: Option.Option<number>) => toHundredths(Option.getOrElse(grams, () => 0))

// One entry for each spool whose grams differ, in spool id order.
export const gramsMoved = (
	before: ReadonlyArray<Usage>,
	after: ReadonlyArray<Usage>,
): ReadonlyArray<GramsMoved> =>
	Array.from(new Set([...before, ...after].map((usage) => usage.spoolId)))
		.toSorted((a, b) => a.localeCompare(b))
		.map((spoolId) => {
			const from = gramsOn(before, spoolId)
			const to = gramsOn(after, spoolId)

			return { spoolId, from, to, takenGrams: (orZero(to) - orZero(from)) / 100 }
		})
		.filter((moved) => moved.takenGrams !== 0)

export type SpoolShift = {
	// None when the weight stays as it is.
	readonly weight: Option.Option<SpoolWeightChange>
	readonly notices: ReadonlyArray<PrintJobNotice>
}

// Moves a spool's weight by a correction. It never goes below 0, and grams given back never lift it above a full spool. The status stays, because only a real use changes it.
export const shiftSpool = (
	spool: Pick<Spool, "id" | "remainingGrams" | "netGrams">,
	takenGrams: number,
): SpoolShift => {
	const before = toHundredths(spool.remainingGrams)
	const wanted = before - toHundredths(takenGrams)
	// A spool weighed above its full weight keeps that weight.
	const ceiling = Math.max(before, toHundredths(spool.netGrams))
	const after = Math.min(ceiling, Math.max(0, wanted))
	const floored: ReadonlyArray<PrintJobNotice> =
		wanted < 0
			? [
					{
						_tag: "SpoolFloored",
						spoolId: spool.id,
						missingGrams: PositiveGrams.make(-wanted / 100),
					},
				]
			: []
	const capped: ReadonlyArray<PrintJobNotice> =
		wanted > ceiling
			? [
					{
						_tag: "SpoolCappedAtFull",
						spoolId: spool.id,
						droppedGrams: PositiveGrams.make((wanted - ceiling) / 100),
					},
				]
			: []

	return {
		weight: Option.liftPredicate(after, (grams) => grams !== before).pipe(
			Option.map((grams) => ({
				spoolId: spool.id,
				fromGrams: spool.remainingGrams,
				toGrams: Grams.make(grams / 100),
			})),
		),
		notices: [...floored, ...capped],
	}
}

type Compared<A> = { readonly from: A; readonly to: A }

const differing = <A>(
	from: A,
	to: A,
	change: (values: Compared<A>) => PrintJobFieldChange,
): ReadonlyArray<PrintJobFieldChange> => (Equal.equals(from, to) ? [] : [change({ from, to })])

// A nozzle or build plate is compared by its id and written in the history by its key.
const fitted = <Id, Key>(
	before: { readonly id: Id; readonly key: Key },
	after: { readonly id: Id; readonly key: Key },
	change: (values: Compared<Key>) => PrintJobFieldChange,
): ReadonlyArray<PrintJobFieldChange> =>
	Equal.equals(before.id, after.id) ? [] : [change({ from: before.key, to: after.key })]

export const fieldChanges = (
	before: CorrectablePrint,
	after: CorrectablePrint,
): ReadonlyArray<PrintJobFieldChange> => [
	...differing(before.outcome, after.outcome, (values) => ({ field: "outcome", ...values })),
	...differing(before.purpose, after.purpose, (values) => ({ field: "purpose", ...values })),
	...differing(before.startedAt, after.startedAt, (values) => ({ field: "startedAt", ...values })),
	...differing(before.finishedAt, after.finishedAt, (values) => ({
		field: "finishedAt",
		...values,
	})),
	...differing(before.minutes, after.minutes, (values) => ({ field: "minutes", ...values })),
	...differing(before.notes, after.notes, (values) => ({ field: "notes", ...values })),
	...differing(before.failureReason, after.failureReason, (values) => ({
		field: "failureReason",
		...values,
	})),
	...fitted(
		{ id: before.leftNozzleId, key: before.leftNozzleKey },
		{ id: after.leftNozzleId, key: after.leftNozzleKey },
		(values) => ({ field: "leftNozzle", ...values }),
	),
	...fitted(
		{ id: before.rightNozzleId, key: before.rightNozzleKey },
		{ id: after.rightNozzleId, key: after.rightNozzleKey },
		(values) => ({ field: "rightNozzle", ...values }),
	),
	...fitted(
		{ id: before.bedId, key: before.bedKey },
		{ id: after.bedId, key: after.bedKey },
		(values) => ({ field: "bed", ...values }),
	),
	...differing(before.needsReview, after.needsReview, (values) => ({
		field: "needsReview",
		...values,
	})),
	...gramsMoved(before.filaments, after.filaments).map(({ spoolId, from, to }) => ({
		field: "grams" as const,
		spoolId,
		from,
		to,
	})),
]

const leftSuccess = (edit: PrintJobEdit) =>
	edit.changes.some((change) => change.field === "outcome" && change.from === "success")

// The items the print had when a correction last took it away from success, taken from its history, newest first. None means no correction ever did.
export const itemsSetAside = (history: ReadonlyArray<PrintJobEdit>) =>
	Arr.head(
		history
			.filter(leftSuccess)
			.flatMap((edit) =>
				edit.changes.flatMap((change) => (change.field === "items" ? [change.from] : [])),
			),
	)

// The products a stock correction would take below zero, each with how many of the items it removes are no longer there.
export const stockShortages = (
	corrections: ReadonlyArray<{ readonly productId: ProductId; readonly quantity: number }>,
	stock: ReadonlyArray<Pick<ProductStock, "productId" | "productSku" | "quantity">>,
): ReadonlyArray<StockShortage> =>
	stock.flatMap(({ productId, productSku, quantity }) => {
		const removed = -(
			corrections.find((correction) => correction.productId === productId)?.quantity ?? 0
		)
		const missing = Math.min(removed, removed - quantity)

		return missing > 0 ? [{ productSku, missing }] : []
	})
