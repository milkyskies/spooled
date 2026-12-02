import { Array as Arr, Equal } from "effect"
import type { PlateRecord } from "../models/plate"
import type { PrintJobOutput, PrintJobRecord } from "../models/print-job"
import type { PrintJobEdit, PrintJobFieldChange } from "../models/print-job-edit"
import type { ProductId } from "../models/product"
import type { ProductStock } from "../models/stock"
import type { StockShortage } from "../models/stock-already-gone"
import { gramsMoved, type Usage } from "./grams"
import { plateSet, waysOf } from "./plate-set"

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
	| "gramsEstimate"
	| "leftNozzleId"
	| "rightNozzleId"
	| "bedId"
	| "leftNozzleKey"
	| "rightNozzleKey"
	| "bedKey"
> & { readonly filaments: ReadonlyArray<Usage> }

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
	...differing(before.gramsEstimate, after.gramsEstimate, (values) => ({
		field: "gramsEstimate",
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

// The products among the items that are made from several plates. Which of their runs completes an item cannot be worked out again once a run's result changes.
export const setProducts = (
	plates: ReadonlyArray<PlateRecord>,
	items: ReadonlyArray<Pick<PrintJobOutput, "productId" | "productSku">>,
) =>
	Array.from(
		new Set(
			items
				.filter((item) =>
					waysOf(plates, item.productId).some(
						(way) => plateSet(plates, item.productId, way).length > 1,
					),
				)
				.map((item) => item.productSku),
		),
	).toSorted((a, b) => a.localeCompare(b))
