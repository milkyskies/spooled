import { Plus } from "lucide-react"
import { useState } from "react"
import { TaskForm } from "@/features/shared/components/task-form"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"
import type { TaskWho } from "@/models/task"
import { type TaskValues, useCreateTask } from "@/services/api/task/use-create-task"

interface AddTaskProps {
	// The design a page is about. Without it the form asks.
	designSlug?: string
	who: TaskWho
	className?: string
	formClassName?: string
}

export function AddTask(props: AddTaskProps) {
	const [open, setOpen] = useState(false)
	const create = useCreateTask()

	const add = (values: TaskValues, onSaved: () => void) => {
		create.mutate(values, { onSuccess: onSaved })
	}

	if (!open) {
		return (
			<Button variant="outline" className={props.className} onClick={() => setOpen(true)}>
				<Plus aria-hidden />
				Add a task
			</Button>
		)
	}

	return (
		<div className={cn("w-full", props.formClassName)}>
			<TaskForm
				start={{
					text: "",
					who: props.who,
					designSlug: props.designSlug,
					neededBeforePlateIds: [],
				}}
				fixedDesign={props.designSlug !== undefined}
				submitLabel="Add"
				cancelLabel="Close"
				busy={create.isPending}
				problem={create.isError ? problemText("The task was not added", create.error) : undefined}
				onSubmit={add}
				onCancel={() => {
					create.reset()
					setOpen(false)
				}}
			/>
		</div>
	)
}
