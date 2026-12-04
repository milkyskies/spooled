import { Pin } from "lucide-react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import type { QueueEntry } from "@/models/queue-entry"
import { usePinQueueEntry } from "@/services/api/queue/use-pin-queue-entry"
import { pinText } from "../run-plan-wording"

interface RunPinProps {
	entry: QueueEntry
}

// The owner's drag holds the run where it was dropped until the owner hands it back to the planner.
export function RunPin(props: RunPinProps) {
	const unpin = usePinQueueEntry({ optimistic: true })
	const { pin } = props.entry

	if (pin === undefined) return null

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<span className="flex items-center gap-1.5 font-medium">
				<Pin aria-hidden className="size-4" />
				{pinText(pin)}
			</span>
			<Button
				variant="outline"
				size="sm"
				disabled={unpin.isPending}
				onClick={() => unpin.mutate({ id: props.entry.id, pin: null })}
			>
				Let spooled plan
			</Button>
			{unpin.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The pin stayed", unpin.error)}
				</p>
			)}
		</div>
	)
}
