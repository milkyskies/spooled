import { TriangleAlert } from "lucide-react"
import { Warning } from "@/features/shared/components/warning"
import { filamentWarningTexts } from "@/features/shared/filament-warning-text"
import type { FilamentWarning } from "@/models/queue-entry"

interface FilamentWarningsProps {
	warnings: ReadonlyArray<FilamentWarning>
	className?: string
}

export function FilamentWarnings(props: FilamentWarningsProps) {
	const texts = props.warnings.flatMap(filamentWarningTexts)

	if (texts.length === 0) return null

	return (
		<Warning icon={TriangleAlert} title="Check the filament" className={props.className}>
			{texts.map((text) => (
				<li key={text}>{text}</li>
			))}
		</Warning>
	)
}
