import { Option } from "effect"
import { momentText } from "@/features/prints/print-detail-wording"
import {
	gramsText,
	jobPurposeLabels,
	nameOfPart,
	outcomeLabels,
	printMinutesText,
} from "@/features/shared/print-wording"
import { positionLabels } from "@/features/shared/printer-setup"
import { formatGrams } from "@/lib/format"
import type { FinishedItem, GramsEstimate } from "@/models/print-job"
import type {
	PrintChange,
	PrintJobEdit,
	PrintNotice,
	SpoolWeightChange,
	StockChange,
} from "@/models/print-job-edit"
import { ApiFailure, failureOfError } from "@/services/api/api-failure"
import { type PrintRefusal, refusalOf } from "@/services/api/print-job/print-refused"

interface Named {
	readonly key: string
	readonly name: string
}

// What the history calls the things it knows by id or key.
export interface EditNames {
	readonly spool: (spoolId: string) => string
	readonly product: (sku: string) => string
	readonly nozzles: ReadonlyArray<Named>
	readonly beds: ReadonlyArray<Named>
}

interface ChangeLine {
	readonly label: string
	readonly from: string
	readonly to: string
}

const textOrNone = (text: string | undefined) => text ?? "None"

const itemsText = (items: ReadonlyArray<FinishedItem>, names: EditNames) =>
	items.length === 0
		? "None"
		: items.map((item) => `${item.quantity} × ${names.product(item.productSku)}`).join(", ")

const estimateText = (estimate: GramsEstimate | undefined) => {
	switch (estimate) {
		case "plate":
			return "Estimated from the plate"
		case "progress":
			return "Estimated from the progress"
		case "layers":
			return "Estimated from the layers printed"
		case "layer-count":
			return "Estimated from the share of layers printed"
		case undefined:
			return "Not an estimate"
		default: {
			const exhaustive: never = estimate

			return exhaustive
		}
	}
}

const line = <Value>(
	label: string,
	change: { readonly from: Value; readonly to: Value },
	text: (value: Value) => string,
): ChangeLine => ({ label, from: text(change.from), to: text(change.to) })

const partText = (parts: ReadonlyArray<Named>) => (key: string | undefined) =>
	nameOfPart(parts, key) ?? "Not known"

export const changeLine = (change: PrintChange, names: EditNames): ChangeLine => {
	switch (change.field) {
		case "outcome":
			return line("Result", change, (outcome) => outcomeLabels[outcome])
		case "purpose":
			return line("Purpose", change, (purpose) => jobPurposeLabels[purpose])
		case "startedAt":
			return line("Start", change, momentText)
		case "finishedAt":
			return line("End", change, momentText)
		case "minutes":
			return line("Took", change, (minutes) =>
				minutes === undefined ? "Not known" : printMinutesText(minutes),
			)
		case "notes":
			return line("Notes", change, textOrNone)
		case "failureReason":
			return line("Reason", change, textOrNone)
		case "leftNozzle":
			return line(positionLabels["left-nozzle"], change, partText(names.nozzles))
		case "rightNozzle":
			return line(positionLabels["right-nozzle"], change, partText(names.nozzles))
		case "bed":
			return line(positionLabels.bed, change, partText(names.beds))
		case "needsReview":
			return line("Details", change, (needed) => (needed ? "Needed" : "Complete"))
		case "gramsEstimate":
			return line("Grams", change, estimateText)
		case "items":
			return line("Finished items", change, (items) => itemsText(items, names))
		case "grams":
			return line(names.spool(change.spoolId), change, (grams) =>
				grams === undefined ? "Not used" : gramsText(grams),
			)
		default: {
			const exhaustive: never = change

			return exhaustive
		}
	}
}

export const weightLine = (change: SpoolWeightChange, names: EditNames): ChangeLine => ({
	label: `Weight of ${names.spool(change.spoolId)}`,
	from: formatGrams(change.fromGrams),
	to: formatGrams(change.toGrams),
})

export const stockText = (change: StockChange, names: EditNames) => {
	const count = Math.abs(change.quantity)
	const moved = change.quantity < 0 ? "taken out of stock" : "added to stock"

	return `${count} × ${names.product(change.productSku)} ${moved}`
}

export const noticeText = (notice: PrintNotice, names: EditNames) => {
	switch (notice._tag) {
		case "SpoolFloored":
			return `${names.spool(notice.spoolId)} stopped at 0 g, ${formatGrams(notice.missingGrams)} short.`
		case "SpoolCappedAtFull":
			return `${names.spool(notice.spoolId)} stopped at its full weight. ${formatGrams(notice.droppedGrams)} was not added.`
		case "SpoolDeleted":
			return `${names.spool(notice.spoolId)} is deleted, so only the print changed.`
		case "SpoolWeightsKept":
			return "The spool weights stayed as they were."
		case "QueueUnchanged":
			return "This print finished or failed the queue entry, and the edit does not undo it."
		case "ItemsUnknown":
			return "No finished items are known, so nothing was added to stock."
		case "ItemsMoved":
			return `Finished sets changed, so the items of ${notice.productSkus.map(names.product).join(", ")} moved between runs of the set.`
		default: {
			const exhaustive: never = notice

			return exhaustive
		}
	}
}

// What the owner should read after a save, beyond the values the page shows anyway.
export const savedTexts = (edit: PrintJobEdit, names: EditNames): ReadonlyArray<string> => [
	...edit.stock.map((change) => stockText(change, names)),
	...edit.notices.map((notice) => noticeText(notice, names)),
]

export interface ProblemText {
	readonly title: string
	readonly lines: ReadonlyArray<string>
}

const refusalText = (refusal: PrintRefusal, names: EditNames): ProblemText => {
	switch (refusal.kind) {
		case "changed":
			return { title: "This print changed since you opened it.", lines: [] }
		case "ends-before-start":
			return { title: "Not saved. The print would end before it starts.", lines: [] }
		case "stock-gone":
			return {
				title: "Not saved. These items are no longer in stock to take out:",
				lines: refusal.shortages.map(
					({ productSku, missing }) => `${names.product(productSku)}, ${missing} missing`,
				),
			}
		case "set-result":
			return {
				title:
					"Nothing was saved. This print was recorded before the product had all its plates, so spooled cannot tell which sets it belongs to:",
				lines: refusal.productSkus.map(names.product),
			}
		case "nozzle-does-not-fit":
			return { title: "Not saved. The nozzle does not fit that side.", lines: [] }
		case "wrong-link":
			return { title: "Not saved. This link is for another print.", lines: [] }
		case "already-answered":
			return {
				title: `This print was already answered: ${refusal.good ? "good" : "went wrong"}.`,
				lines: [],
			}
		case "not-found":
			return { title: `Not saved. The ${refusal.what} no longer exists.`, lines: [] }
		default: {
			const exhaustive: never = refusal

			return exhaustive
		}
	}
}

const refusalOfError = (error: Error | null): Option.Option<PrintRefusal> =>
	error instanceof ApiFailure ? refusalOf(error.failure) : Option.none()

export const saveProblem = (error: Error, names: EditNames): ProblemText =>
	Option.match(refusalOfError(error), {
		onSome: (refusal) => refusalText(refusal, names),
		onNone: () => {
			const failure = failureOfError(error)

			return {
				title: `Not saved. ${failure.message}`,
				lines: failure.fix === undefined ? [] : [failure.fix],
			}
		},
	})

export const isStale = (error: Error | null) =>
	Option.exists(refusalOfError(error), (refusal) => refusal.kind === "changed")
