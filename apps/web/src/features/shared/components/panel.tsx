import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PanelProps {
	title: string
	aside?: ReactNode
	className?: string
	children: ReactNode
}

export function Panel(props: PanelProps) {
	return (
		<section className={cn("flex flex-col gap-3", props.className)}>
			<header className="flex items-baseline justify-between gap-3 border-b-2 border-foreground pb-1">
				<h2 className="font-heading text-xl font-bold uppercase tracking-wide">{props.title}</h2>
				{props.aside && <div className="text-xs text-muted-foreground">{props.aside}</div>}
			</header>
			{props.children}
		</section>
	)
}
