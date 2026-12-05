import { Plus } from "lucide-react"
import { WhoPicker } from "@/features/shared/components/who-picker"
import type { TaskView } from "@/features/shared/task-list"
import { Button } from "@/features/shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import type { DesignOption, TaskShow } from "@/features/tasks/task-filter"

export const views = [
	{ value: "owner", label: "Mine" },
	{ value: "agent", label: "Agents’" },
	{ value: "all", label: "All" },
] as const

interface TaskFiltersProps {
	view: TaskView
	show: TaskShow
	design: string | undefined
	designs: ReadonlyArray<DesignOption>
	open: number
	waiting: number
	done: number
	adding: boolean
	onViewChange: (view: TaskView) => void
	onShowChange: (show: TaskShow) => void
	onDesignChange: (design: string | undefined) => void
	onAdd: () => void
}

export function TaskFilters(props: TaskFiltersProps) {
	const shows = [
		{ value: "open", label: `Open ${props.open}` },
		{ value: "waiting", label: `Waiting ${props.waiting}` },
		{ value: "done", label: `Done ${props.done}` },
	] as const

	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
			<WhoPicker
				legend="Whose tasks"
				options={views}
				value={props.view}
				onChange={props.onViewChange}
			/>
			<WhoPicker
				legend="Open, waiting or done"
				options={shows}
				value={props.show}
				onChange={props.onShowChange}
			/>
			<NativeSelect
				aria-label="Design"
				className="w-56"
				value={props.design ?? ""}
				onChange={(event) => props.onDesignChange(event.target.value || undefined)}
			>
				<NativeSelectOption value="">Every design</NativeSelectOption>
				{props.designs.map((design) => (
					<NativeSelectOption key={design.value} value={design.value}>
						{design.label}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<Button
				variant={props.adding ? "secondary" : "default"}
				className="ml-auto"
				aria-pressed={props.adding}
				onClick={props.onAdd}
			>
				<Plus aria-hidden />
				Add a task
			</Button>
		</div>
	)
}
