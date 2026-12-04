import { useSuspenseQuery } from "@tanstack/react-query"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatClock } from "@/lib/format"
import type { Action, ActionKind } from "@/models/action"
import { getActionsNeedingYouQueryOptions } from "@/services/api/actions/get-actions-needing-you-query-options"
import { useChangeAction } from "@/services/api/actions/use-change-action"

const kindWording: Record<ActionKind, string> = {
	move_queue_entry: "Mark the queue entry as printing",
}

interface ActionRowProps {
	action: Action
}

function ActionRow(props: ActionRowProps) {
	const action = props.action
	const change = useChangeAction()

	return (
		<li className="flex flex-col gap-2 py-3">
			<div className="min-w-0 wrap-anywhere">
				<p className="font-medium">
					{kindWording[action.kind]}: {action.subject}
				</p>
				<p className="text-sm text-late">It failed every time.</p>
				{action.lastError && <p className="text-sm">Last error: {action.lastError}</p>}
				<p className="text-xs text-muted-foreground">
					{action.attempts} {action.attempts === 1 ? "attempt" : "attempts"}, last at{" "}
					{formatClock(action.updatedAt)}
				</p>
			</div>
			<div className="grid grid-cols-2 gap-2">
				<Button
					variant="outline"
					disabled={change.isPending}
					onClick={() => change.mutate({ id: action.id, change: "retry" })}
				>
					Try again
				</Button>
				<Button
					variant="outline"
					disabled={change.isPending}
					onClick={() => change.mutate({ id: action.id, change: "skip" })}
				>
					Skip
				</Button>
			</div>
			{change.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The change was not saved", change.error)}
				</p>
			)}
		</li>
	)
}

export function ActionsNeedingYou() {
	const { data: actions } = useSuspenseQuery(getActionsNeedingYouQueryOptions())

	if (actions.length === 0) return null

	return (
		<Panel
			title="Actions that gave up"
			as="h3"
			aside={actions.length === 1 ? "1 thing" : `${actions.length} things`}
		>
			<ul className="flex flex-col divide-y">
				{actions.map((action) => (
					<ActionRow key={action.id} action={action} />
				))}
			</ul>
		</Panel>
	)
}
