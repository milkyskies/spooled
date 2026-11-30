import { Wrench } from "lucide-react"
import { setupChangeText } from "@/features/shared/printer-setup"
import { cn } from "@/lib/utils"
import type { SetupChange } from "@/models/queue-entry"

interface SetupWarningProps {
	changes: ReadonlyArray<SetupChange>
	className?: string
}

export function SetupWarning(props: SetupWarningProps) {
	if (props.changes.length === 0) return null

	return (
		<div className={cn("flex gap-2 bg-foreground px-3 py-2 text-background", props.className)}>
			<Wrench aria-hidden className="mt-0.5 size-4 shrink-0" />
			<div className="min-w-0 text-sm wrap-anywhere">
				<p className="font-medium">Change before printing</p>
				<ul className="text-xs">
					{props.changes.map((change) => (
						<li key={change.position}>{setupChangeText(change)}</li>
					))}
				</ul>
			</div>
		</div>
	)
}
