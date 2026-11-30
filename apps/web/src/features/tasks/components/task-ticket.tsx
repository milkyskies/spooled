import type { ReactNode } from "react"

interface TaskTicketProps {
	title: ReactNode
	aside?: ReactNode
	children: ReactNode
}

export function TaskTicket(props: TaskTicketProps) {
	return (
		<section className="mb-5 flex min-w-0 break-inside-avoid-page flex-col border-t-[6px] border-rail bg-ticket px-3 pt-1 pb-1 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)] lg:break-inside-avoid">
			<header className="flex items-center justify-between gap-3">
				<h3 className="flex min-h-11 min-w-0 items-center font-heading text-2xl font-bold leading-tight wrap-anywhere">
					{props.title}
				</h3>
				{props.aside && <p className="shrink-0 text-xs text-ticket-foreground/70">{props.aside}</p>}
			</header>
			{props.children}
		</section>
	)
}
