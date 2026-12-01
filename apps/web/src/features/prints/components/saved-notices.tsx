import { type EditNames, savedTexts } from "@/features/prints/edit-wording"
import type { PrintJobEdit } from "@/models/print-job-edit"

interface SavedNoticesProps {
	edit: PrintJobEdit | undefined
	names: EditNames
}

export function SavedNotices(props: SavedNoticesProps) {
	const texts = props.edit === undefined ? [] : savedTexts(props.edit, props.names)

	return (
		<div role="status" className="max-w-3xl empty:hidden">
			{texts.length > 0 && (
				<div className="tile p-3 text-sm wrap-anywhere">
					<p className="font-medium">Saved</p>
					{texts.map((text) => (
						<p key={text}>{text}</p>
					))}
				</div>
			)}
		</div>
	)
}
