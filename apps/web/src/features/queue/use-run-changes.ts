import { useState } from "react"
import { withRunChanges } from "@/features/queue/run-ticks"
import type { QueueEntry, RunChange } from "@/models/queue-entry"
import { useChangeRun, usePendingRunChanges } from "@/services/api/queue/use-change-run"

export const useRunChanges = (stored: QueueEntry) => {
	const [failed, setFailed] = useState(false)
	const pending = usePendingRunChanges(stored.id)
	const changeRun = useChangeRun(stored.id, { onError: () => setFailed(true) })

	const change = (next: RunChange) => {
		setFailed(false)
		changeRun.mutate(next)
	}

	return { entry: withRunChanges(stored, pending), failed, change }
}
