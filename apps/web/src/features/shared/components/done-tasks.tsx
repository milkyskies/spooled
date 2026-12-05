import { ChevronDown } from "lucide-react"
import { type ReactNode, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface DoneTasksProps {
	count: number
	label?: string
	children: ReactNode
}

export function DoneTasks(props: DoneTasksProps) {
	const [open, setOpen] = useState(false)

	if (props.count === 0) return null

	return (
		<div className="flex min-w-0 flex-col gap-1">
			<Button
				variant="ghost"
				className="w-fit px-2 -ml-2"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				<ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
				{props.label ?? `${props.count} done`}
			</Button>
			{open && props.children}
		</div>
	)
}
