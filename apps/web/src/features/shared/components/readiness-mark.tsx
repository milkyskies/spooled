import { Check, ChevronDown, CircleHelp, TriangleAlert } from "lucide-react"
import { type ReactNode, type Ref, useId, useState } from "react"
import { CheckReason } from "@/features/shared/components/check-reason"
import { markOf, unmetChecks } from "@/features/shared/readiness"
import { cn } from "@/lib/utils"
import type { Readiness } from "@/models/readiness"

interface ReadinessMarkProps {
	readiness: Readiness
	// What is or is not ready, for a screen reader that meets the mark on its own.
	name: string
	buttonRef?: Ref<HTMLButtonElement>
	className?: string
	defaultOpen?: boolean | undefined
	// Shown under the reasons.
	children?: ReactNode
}

export function ReadinessMark(props: ReadinessMarkProps) {
	const reasonsId = useId()
	const [open, setOpen] = useState(props.defaultOpen ?? false)
	const mark = markOf(props.readiness)

	if (mark === "ready") {
		return (
			<p
				className={cn(
					"flex min-h-11 items-center gap-2 text-sm font-medium text-live",
					props.className,
				)}
			>
				<Check aria-hidden strokeWidth={2.5} className="size-4 shrink-0" />
				Ready
			</p>
		)
	}

	const Icon = mark === "failed" ? TriangleAlert : CircleHelp

	return (
		<div className={cn("min-w-0", props.className)}>
			<button
				type="button"
				ref={props.buttonRef}
				aria-expanded={open}
				aria-controls={open ? reasonsId : undefined}
				className={cn(
					"flex min-h-11 w-full items-center gap-2 rounded-md text-left text-sm font-medium outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
					mark === "failed" && "text-late",
				)}
				onClick={() => setOpen(!open)}
			>
				<Icon aria-hidden className="size-4 shrink-0" />
				Not ready
				<span className="sr-only">{props.name}</span>
				<ChevronDown
					aria-hidden
					className={cn("ml-auto size-4 shrink-0 text-muted-foreground", open && "rotate-180")}
				/>
			</button>
			{open && (
				<div id={reasonsId} className="flex flex-col gap-3 pb-2">
					<ul className="flex flex-col gap-2">
						{unmetChecks(props.readiness).map((check) => (
							<CheckReason key={check.kind} check={check} />
						))}
					</ul>
					{props.children}
				</div>
			)}
		</div>
	)
}
