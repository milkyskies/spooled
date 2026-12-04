import { ChevronDown, CircleCheck } from "lucide-react"
import { useId, useState } from "react"
import { countTicked, opensTicks, runTicks } from "@/features/queue/run-ticks"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { cn } from "@/lib/utils"
import { type QueueEntry, RunChange } from "@/models/queue-entry"

interface RunTicksProps {
	entry: QueueEntry
	number: number
	onChange: (change: RunChange) => void
	defaultOpen?: boolean | undefined
}

export function RunTicks(props: RunTicksProps) {
	const { entry } = props
	const listId = useId()
	const [opened, setOpened] = useState(props.defaultOpen ?? false)
	const alwaysOpen = opensTicks(entry, props.number)
	const rows = runTicks(entry)
	const title = entry.status === "printing" ? "This print" : "Before printing"
	const count = `${countTicked(entry)} of ${rows.length}`

	return (
		<div className="px-3 pt-1">
			{alwaysOpen ? (
				<div className="flex min-h-11 items-center justify-between gap-2 text-sm">
					<h4 className="font-medium">{title}</h4>
					<span className="text-xs text-muted-foreground">{count}</span>
				</div>
			) : (
				<Button
					variant="ghost"
					className="w-full justify-start px-0"
					aria-expanded={opened}
					aria-controls={opened ? listId : undefined}
					onClick={() => setOpened(!opened)}
				>
					{title}
					<span className="sr-only">{entry.title}</span>
					<span className="ml-auto text-xs font-normal text-muted-foreground">{count}</span>
					<ChevronDown
						aria-hidden
						className={cn("text-muted-foreground", opened && "rotate-180")}
					/>
				</Button>
			)}
			{(alwaysOpen || opened) && (
				<ul id={listId} aria-label={`${title}, ${entry.title}`} className="border-y">
					{rows.map((row) => (
						<li key={row.tick} className="border-b last:border-b-0">
							{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
							<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
								<Checkbox
									checked={entry[row.tick]}
									onCheckedChange={(checked) =>
										props.onChange(new RunChange({ [row.tick]: checked }))
									}
								/>
								{row.label}
							</label>
						</li>
					))}
				</ul>
			)}
			<div role="status">
				{entry.readyToStart && entry.status === "queued" && (
					<p className="flex min-h-11 items-center gap-2 text-sm font-medium text-live">
						<CircleCheck aria-hidden className="size-4 shrink-0" />
						Ready to start
					</p>
				)}
			</div>
		</div>
	)
}
