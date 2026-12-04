import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatDay } from "@/lib/format"
import { getOwedPrintsQueryOptions } from "@/services/api/queue/get-owed-prints-query-options"
import { usePlanQueue } from "@/services/api/queue/use-plan-queue"
import {
	cancelledRunNote,
	countByPlate,
	owedHeadline,
	plateCountText,
	queuedText,
	queueQuestion,
} from "../owed-prints"

export function OwedPanel() {
	const { data: owed } = useSuspenseQuery(getOwedPrintsQueryOptions())
	const plan = usePlanQueue()
	const [asking, setAsking] = useState(false)
	const counts = countByPlate(owed.runs)
	const nextDue = owed.runs.find((run) => run.dueOn !== undefined)?.dueOn

	return (
		<Panel title="Owed" as="h3" aside={owedHeadline(owed.runs, owed.unplanned)}>
			{counts.length > 0 && (
				<ul className="flex flex-col divide-y text-sm">
					{counts.map((count) => (
						<li key={count.plateId} className="py-2 wrap-anywhere">
							<span className="font-medium">{plateCountText(count)}</span>{" "}
							<span className="text-muted-foreground">{count.designSlug}</span>
						</li>
					))}
				</ul>
			)}
			{nextDue !== undefined && (
				<p className="text-sm text-muted-foreground">
					The first order is due {formatDay(nextDue)}.
				</p>
			)}
			{counts.length > 0 && <p className="text-sm text-muted-foreground">{cancelledRunNote}</p>}
			{owed.unplanned.length > 0 && (
				<p className="text-sm wrap-anywhere">
					No plate makes{" "}
					{owed.unplanned.map((item) => `${item.short} × ${item.productSku}`).join(", ")}.
				</p>
			)}
			{plan.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("Nothing was added", plan.error)}
				</p>
			)}
			{plan.isSuccess && !asking && <p className="text-sm">{queuedText(plan.data)}</p>}
			{counts.length > 0 &&
				(asking ? (
					<div className="flex flex-wrap items-center gap-2">
						<p className="text-sm font-medium">{queueQuestion(owed.runs)}</p>
						<Button
							disabled={plan.isPending}
							onClick={() => plan.mutate(undefined, { onSettled: () => setAsking(false) })}
						>
							Queue
						</Button>
						<Button variant="outline" onClick={() => setAsking(false)}>
							Cancel
						</Button>
					</div>
				) : (
					<Button
						className="w-fit"
						onClick={() => {
							plan.reset()
							setAsking(true)
						}}
					>
						Queue what is owed
					</Button>
				))}
		</Panel>
	)
}
