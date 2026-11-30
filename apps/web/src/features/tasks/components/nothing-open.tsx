import type { TaskView } from "@/features/shared/task-list"
import { Button } from "@/features/shared/ui/button"

interface NothingOpenProps {
	view: TaskView
	// Open tasks of everyone.
	elsewhere: number
	onShowAll: () => void
}

const headings: Record<TaskView, string> = {
	owner: "Nothing for you to do",
	agent: "Nothing for an agent to do",
	all: "No open tasks",
}

export function NothingOpen(props: NothingOpenProps) {
	return (
		<div className="flex min-h-44 flex-col items-center justify-center gap-2 border-2 border-dashed border-muted-foreground/40 px-4 py-6 text-center">
			<p className="font-heading text-2xl font-bold">{headings[props.view]}</p>
			{props.elsewhere > 0 ? (
				<>
					<p className="text-sm text-muted-foreground">
						{props.view === "owner" ? "Agents have" : "You have"} {props.elsewhere} open.
					</p>
					<Button variant="outline" onClick={props.onShowAll}>
						Show all
					</Button>
				</>
			) : (
				<p className="max-w-prose text-sm text-muted-foreground">
					Add one here, or Claude adds them through MCP.
				</p>
			)}
		</div>
	)
}
