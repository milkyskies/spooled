import { Wrench } from "lucide-react"
import { Warning } from "@/features/shared/components/warning"
import { setupChangeText } from "@/features/shared/printer-setup"
import type { SetupChange } from "@/models/queue-entry"

interface SetupWarningProps {
	changes: ReadonlyArray<SetupChange>
	className?: string
}

export function SetupWarning(props: SetupWarningProps) {
	if (props.changes.length === 0) return null

	return (
		<Warning icon={Wrench} title="Change before printing" className={props.className}>
			{props.changes.map((change) => (
				<li key={change.position}>{setupChangeText(change)}</li>
			))}
		</Warning>
	)
}
