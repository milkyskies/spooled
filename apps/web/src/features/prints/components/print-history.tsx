import { useSuspenseQuery } from "@tanstack/react-query"
import {
	changeLine,
	type EditNames,
	noticeText,
	stockText,
	weightLine,
} from "@/features/prints/edit-wording"
import { momentText } from "@/features/prints/print-detail-wording"
import type { PrintJobEdit } from "@/models/print-job-edit"
import { getPrintJobEditsQueryOptions } from "@/services/api/print-job/get-print-job-edits-query-options"

interface PrintHistoryProps {
	id: string
	names: EditNames
}

interface EditEntryProps {
	edit: PrintJobEdit
	names: EditNames
}

function EditEntry(props: EditEntryProps) {
	const { edit, names } = props
	const lines = [
		...edit.changes.map((change) => changeLine(change, names)),
		...edit.spoolWeights.map((change) => weightLine(change, names)),
	]
	const texts = [
		...edit.stock.map((change) => stockText(change, names)),
		...edit.notices.map((notice) => noticeText(notice, names)),
	]

	return (
		<li className="flex flex-col gap-1 py-2 text-sm wrap-anywhere">
			<h3 className="flex flex-wrap justify-between gap-x-3 font-medium">
				<span>{momentText(edit.at)}</span>
				<span className="font-normal text-muted-foreground">by {edit.actor}</span>
			</h3>
			<ul className="flex flex-col gap-1">
				{lines.map((line, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: The lines of a saved edit never change, and two spools of one filament can read the same.
					<li key={index} className="whitespace-pre-wrap">
						{line.label}: <span className="text-muted-foreground">{line.from}</span>{" "}
						<span aria-hidden>→</span>
						<span className="sr-only">to</span> {line.to}
					</li>
				))}
				{texts.map((text) => (
					<li key={text}>{text}</li>
				))}
			</ul>
		</li>
	)
}

export function PrintHistory(props: PrintHistoryProps) {
	const { data: edits } = useSuspenseQuery(getPrintJobEditsQueryOptions(props.id))

	if (edits.length === 0) {
		return <p className="text-sm text-muted-foreground">Nobody corrected this print.</p>
	}

	return (
		<ul className="divide-y tile px-3 py-1">
			{edits.map((edit) => (
				<EditEntry key={edit.id} edit={edit} names={props.names} />
			))}
		</ul>
	)
}
