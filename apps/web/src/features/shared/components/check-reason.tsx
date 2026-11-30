import { CircleHelp, CircleX } from "lucide-react"
import { checkLabels, type UnmetCheck, unmetLabels } from "@/features/shared/readiness"
import { cn } from "@/lib/utils"

interface CheckReasonProps {
	check: UnmetCheck
}

const icons = { fail: CircleX, unknown: CircleHelp }

export function CheckReason(props: CheckReasonProps) {
	const { kind, state, detail } = props.check
	const Icon = icons[state]

	return (
		<li className="flex gap-2 text-xs">
			<Icon
				aria-hidden
				className={cn(
					"mt-0.5 size-3.5 shrink-0",
					state === "fail" ? "text-late" : "text-muted-foreground",
				)}
			/>
			<div className="min-w-0 wrap-anywhere">
				<p className="font-medium">
					{checkLabels[kind]}: {unmetLabels[state].toLowerCase()}
				</p>
				{detail && <p>{detail}</p>}
			</div>
		</li>
	)
}
