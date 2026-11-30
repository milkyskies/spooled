import { Check } from "lucide-react"
import type { ReactNode } from "react"

interface PrintAnywayMarkProps {
	children?: ReactNode
}

export function PrintAnywayMark(props: PrintAnywayMarkProps) {
	return (
		<div className="flex min-h-11 items-center justify-between gap-2 rounded-md bg-selected pl-3 text-sm font-medium text-selected-foreground">
			<span className="flex items-center gap-2">
				<Check aria-hidden strokeWidth={2.5} className="size-4 shrink-0" />
				Print anyway
			</span>
			{props.children}
		</div>
	)
}
