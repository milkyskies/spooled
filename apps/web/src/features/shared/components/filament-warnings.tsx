import { TriangleAlert } from "lucide-react"
import { filamentWarningTexts } from "@/features/shared/filament-warning-text"
import { cn } from "@/lib/utils"
import type { FilamentWarning } from "@/models/queue-entry"

interface FilamentWarningsProps {
	warnings: ReadonlyArray<FilamentWarning>
	className?: string
}

export function FilamentWarnings(props: FilamentWarningsProps) {
	const texts = props.warnings.flatMap(filamentWarningTexts)

	if (texts.length === 0) return null

	return (
		<div className={cn("flex gap-2 bg-foreground px-3 py-2 text-background", props.className)}>
			<TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
			<div className="min-w-0 text-sm wrap-anywhere">
				<p className="font-medium">Check the filament</p>
				<ul className="flex flex-col gap-1 text-xs">
					{texts.map((text) => (
						<li key={text}>{text}</li>
					))}
				</ul>
			</div>
		</div>
	)
}
