import { useQuery } from "@tanstack/react-query"
import { TriangleAlert } from "lucide-react"
import { printingNotReady } from "@/features/now/printing-not-ready"
import { CheckReason } from "@/features/shared/components/check-reason"
import { Warning } from "@/features/shared/components/warning"
import { unmetChecks } from "@/features/shared/readiness"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

export function PrintingWarning() {
	// The printer card must show while the queue loads or fails, so this never suspends.
	const { data: entries } = useQuery(getQueueQueryOptions())

	return printingNotReady(entries ?? []).map((entry) => (
		<Warning key={entry.id} icon={TriangleAlert} title={`${entry.title} is printing but not ready`}>
			{unmetChecks(entry.readiness).map((check) => (
				<CheckReason key={check.kind} check={check} />
			))}
		</Warning>
	))
}
