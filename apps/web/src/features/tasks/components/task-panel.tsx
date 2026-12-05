import { Link } from "@tanstack/react-router"
import { Check, Pencil, RotateCcw } from "lucide-react"
import { DetailPanel } from "@/features/shared/components/detail-panel"
import { EditTask } from "@/features/shared/components/edit-task"
import { NeededBefore } from "@/features/shared/components/needed-before"
import { ReadyNow } from "@/features/shared/components/ready-now"
import { failedTickWording } from "@/features/shared/components/task-row"
import { Button } from "@/features/shared/ui/button"
import type { FailedTick } from "@/features/shared/use-task-ticks"
import { whoWord } from "@/features/tasks/components/task-columns"
import { formatDate } from "@/lib/format"
import type { Task } from "@/models/task"

interface TaskPanelProps {
	task: Task
	// Every task of the same design, and those of them in the owner's list, for moving the task up and down.
	designTasks: ReadonlyArray<Task>
	shown: ReadonlyArray<Task>
	editing: boolean
	failed: FailedTick | undefined
	onToggle: (task: Task) => void
	onEdit: (editing: boolean) => void
	onClose: () => void
}

interface FactProps {
	label: string
	value: string
}

function Fact(props: FactProps) {
	return (
		<div className="flex flex-col">
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd className="text-sm">{props.value}</dd>
		</div>
	)
}

export function TaskPanel(props: TaskPanelProps) {
	const task = props.task
	const done = task.doneAt !== undefined

	return (
		<DetailPanel
			label="Task"
			title={
				<h2 className="type-title wrap-anywhere">
					{task.designSlug ? (
						<Link
							to="/designs/$slug"
							params={{ slug: task.designSlug }}
							className="hover:underline"
						>
							{task.designName}
						</Link>
					) : (
						"No design"
					)}
				</h2>
			}
			onClose={props.onClose}
		>
			{props.editing && !done ? (
				<div className="p-3">
					<EditTask
						task={task}
						designTasks={props.designTasks}
						shown={props.shown}
						onClose={() => props.onEdit(false)}
					/>
				</div>
			) : (
				<div className="flex flex-col gap-4 p-3">
					<div className="flex flex-col gap-1">
						<p className="whitespace-pre-wrap wrap-anywhere">{task.text}</p>
						{!done && <NeededBefore task={task} />}
					</div>
					{task.waitingFor !== undefined && !done && (
						<div className="flex flex-col items-start gap-2 rounded-md border border-dashed p-3">
							<p className="text-sm">
								<span className="text-muted-foreground">Waiting for </span>
								<span className="wrap-anywhere">{task.waitingFor}</span>
							</p>
							<ReadyNow task={task} variant="default" />
						</div>
					)}
					{props.failed && (
						<p role="alert" className="text-sm font-medium text-late">
							{failedTickWording(props.failed)}
						</p>
					)}
					<dl className="grid grid-cols-3 gap-3">
						<Fact label="Who" value={whoWord(task.who)} />
						<Fact label="Added" value={formatDate(task.createdAt)} />
						{task.doneAt && <Fact label="Done" value={formatDate(task.doneAt)} />}
					</dl>
					<div className="flex flex-wrap gap-2">
						{done ? (
							<Button variant="outline" onClick={() => props.onToggle(task)}>
								<RotateCcw aria-hidden />
								Reopen
							</Button>
						) : (
							<>
								<Button
									variant={task.waitingFor === undefined ? "default" : "outline"}
									onClick={() => props.onToggle(task)}
								>
									<Check aria-hidden />
									Mark done
								</Button>
								<Button variant="outline" onClick={() => props.onEdit(true)}>
									<Pencil aria-hidden />
									Edit
								</Button>
							</>
						)}
					</div>
				</div>
			)}
		</DetailPanel>
	)
}
