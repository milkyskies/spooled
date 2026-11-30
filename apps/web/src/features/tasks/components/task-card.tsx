import type { ReactNode } from "react"

interface TaskCardProps {
	title: ReactNode
	aside?: ReactNode
	children: ReactNode
}

export function TaskCard(props: TaskCardProps) {
	return (
		<section className="mb-5 flex min-w-0 break-inside-avoid-page flex-col tile px-3 pt-1 pb-1 lg:break-inside-avoid">
			<header className="flex items-center justify-between gap-3">
				<h3 className="flex min-h-11 min-w-0 items-center type-title wrap-anywhere">
					{props.title}
				</h3>
				{props.aside && <p className="shrink-0 text-xs text-muted-foreground">{props.aside}</p>}
			</header>
			{props.children}
		</section>
	)
}
