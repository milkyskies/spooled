import { useId, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { Input } from "@/features/shared/ui/input"
import { gapText, intervalText, sinceText, stateText } from "@/features/upkeep/upkeep-wording"
import { cn } from "@/lib/utils"
import type { UpkeepTask } from "@/models/upkeep"
import { useDeleteUpkeepTask, useMarkUpkeepDone } from "@/services/api/upkeep/use-upkeep-changes"

interface UpkeepTaskRowProps {
	task: UpkeepTask
}

export function UpkeepTaskRow(props: UpkeepTaskRowProps) {
	const { task } = props
	const [asking, setAsking] = useState(false)
	const [comment, setComment] = useState("")
	const commentId = useId()
	const done = useMarkUpkeepDone()
	const remove = useDeleteUpkeepTask()
	const gap = gapText(task)

	return (
		<li className="flex flex-col gap-2 py-3">
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 font-medium wrap-anywhere">{task.name}</span>
				<span
					className={cn(
						"shrink-0 text-sm font-medium tabular-nums",
						task.state === "due" && "text-destructive",
					)}
				>
					{stateText(task)}
				</span>
			</div>
			<p className="text-sm text-muted-foreground">{task.ownerName}</p>
			<p className="text-sm text-muted-foreground">{intervalText(task)}</p>
			<p className="text-sm text-muted-foreground tabular-nums">{sinceText(task)}</p>
			{gap && <p className="text-xs text-muted-foreground">{gap}</p>}
			{task.note && <p className="text-sm wrap-anywhere">{task.note}</p>}
			{asking ? (
				<div className="flex flex-col gap-2">
					<label htmlFor={commentId} className="text-sm">
						What was done? Optional.
					</label>
					<Input
						id={commentId}
						autoComplete="off"
						value={comment}
						onChange={(event) => setComment(event.target.value)}
					/>
					<div className="flex gap-2">
						<Button
							disabled={done.isPending}
							onClick={() =>
								done.mutate(
									{ id: task.id, comment: comment.trim() === "" ? undefined : comment.trim() },
									{
										onSuccess: () => {
											setAsking(false)
											setComment("")
										},
									},
								)
							}
						>
							Save as done
						</Button>
						<Button variant="outline" onClick={() => setAsking(false)}>
							Cancel
						</Button>
					</div>
					{done.isError && (
						<p role="alert" className="text-sm text-destructive">
							Could not save. The task is not marked done.
						</p>
					)}
				</div>
			) : (
				<div className="flex gap-2">
					<Button variant="outline" onClick={() => setAsking(true)}>
						Done
					</Button>
					<Button
						variant="ghost"
						disabled={remove.isPending}
						onClick={() => remove.mutate(task.id)}
					>
						Delete
					</Button>
				</div>
			)}
		</li>
	)
}
