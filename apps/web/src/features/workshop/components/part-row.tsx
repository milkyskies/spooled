import { Pencil } from "lucide-react"
import { useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { PartEditor } from "@/features/workshop/components/part-editor"
import { cn } from "@/lib/utils"
import type { Bed } from "@/models/bed"
import type { Nozzle } from "@/models/nozzle"
import type { PartKind } from "@/services/api/fitted/use-update-part"

interface PartRowProps {
	kind: PartKind
	part: Nozzle | Bed
	facts: string
	notes: ReadonlyArray<string>
	place: string | undefined
}

export function PartRow(props: PartRowProps) {
	const [editing, setEditing] = useState(false)

	if (editing) {
		return (
			<li className="py-3">
				<PartEditor
					part={props.kind}
					partKey={props.part.key}
					name={props.part.name}
					retired={props.part.retired}
					onClose={() => setEditing(false)}
				/>
			</li>
		)
	}

	return (
		<li className="flex items-start gap-1">
			<div
				className={cn(
					"min-w-0 flex-1 py-1.5 wrap-anywhere",
					props.part.retired && "text-muted-foreground",
				)}
			>
				<div className="flex flex-wrap items-baseline justify-between gap-x-3">
					<h3 className="type-heading">{props.part.name}</h3>
					{props.place && <p className="text-xs">{props.place}</p>}
				</div>
				<p className="text-sm">{props.facts}</p>
				{props.notes.map((note) => (
					<p key={note} className="text-xs whitespace-pre-wrap text-muted-foreground">
						{note}
					</p>
				))}
			</div>
			<Button
				variant="ghost"
				className="-mr-2 w-11 px-0 text-muted-foreground"
				aria-label={`Edit ${props.part.name}`}
				onClick={() => setEditing(true)}
			>
				<Pencil aria-hidden />
			</Button>
		</li>
	)
}
