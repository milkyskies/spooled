import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PanelProps {
	title: string
	aside?: ReactNode
	// A panel inside a titled column of a page heads one level lower.
	as?: "h2" | "h3"
	className?: string
	children: ReactNode
}

export function Panel(props: PanelProps) {
	const Heading = props.as ?? "h2"

	return (
		<section className={cn("flex flex-col gap-3", props.className)}>
			<header
				className={cn(
					"flex items-baseline justify-between gap-3",
					Heading === "h2" && "border-b pb-1",
				)}
			>
				<Heading className={Heading === "h2" ? "type-heading" : "text-sm font-medium"}>
					{props.title}
				</Heading>
				{props.aside && <div className="text-xs text-muted-foreground">{props.aside}</div>}
			</header>
			{props.children}
		</section>
	)
}
