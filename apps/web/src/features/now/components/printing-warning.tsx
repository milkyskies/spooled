import { useQuery } from "@tanstack/react-query"
import { TriangleAlert } from "lucide-react"
import { type PrintingChecks, printingChecks, waivedTitle } from "@/features/now/printing-checks"
import { CheckReason } from "@/features/shared/components/check-reason"
import { Warning } from "@/features/shared/components/warning"
import { getQueueQueryOptions } from "@/services/api/queue/get-queue-query-options"

function WaivedChecks(props: { printing: PrintingChecks }) {
	return (
		<details className="rounded-md bg-selected px-3 text-sm text-selected-foreground">
			<summary className="flex min-h-11 cursor-pointer items-center font-medium">
				{waivedTitle(props.printing)}
			</summary>
			<ul className="flex flex-col gap-1 pb-2">
				{props.printing.checks.map((check) => (
					<CheckReason key={check.kind} check={check} />
				))}
			</ul>
		</details>
	)
}

export function PrintingWarning() {
	// The printer card must show while the queue loads or fails, so this never suspends.
	const { data: entries } = useQuery(getQueueQueryOptions())

	return printingChecks(entries ?? []).map((printing) =>
		printing.kind === "waived" ? (
			<WaivedChecks key={printing.id} printing={printing} />
		) : (
			<Warning
				key={printing.id}
				icon={TriangleAlert}
				title={`${printing.title} is printing but not ready`}
			>
				{printing.checks.map((check) => (
					<CheckReason key={check.kind} check={check} />
				))}
			</Warning>
		),
	)
}
