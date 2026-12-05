import { cn } from "@/lib/utils"
import type { QueueEntry } from "@/models/queue-entry"
import { isBehind, modelChangedText, runVersionText, shortHash } from "../run-version-wording"

interface RunVersionLabelProps {
	entry: QueueEntry
	className?: string
}

// The version line every queue row and Next up shows, so the owner knows which file a Start sends.
export function RunVersionLabel(props: RunVersionLabelProps) {
	const { entry } = props

	if (entry.modelChanged) {
		return <span className={cn("font-medium text-late", props.className)}>{modelChangedText}</span>
	}

	if (entry.version === undefined) return null

	const behind = isBehind(entry.version)

	return (
		<span
			title={`File ${shortHash(entry.version.fingerprint)}`}
			className={cn(behind ? "font-medium text-caution" : "text-muted-foreground", props.className)}
		>
			{runVersionText(entry.version)}
		</span>
	)
}
