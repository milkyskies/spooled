import { X } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/features/shared/ui/button"

interface DetailPanelProps {
	label: string
	title: ReactNode
	actions?: ReactNode
	onClose: () => void
	children: ReactNode
}

// The selected row of a list page, held beside the table and scrolled on its own so the table keeps its place.
export function DetailPanel(props: DetailPanelProps) {
	return (
		<aside
			aria-label={props.label}
			className="sticky top-[calc(2.8125rem+1rem)] flex max-h-[calc(100dvh-2.8125rem-2rem)] min-w-0 flex-col overflow-hidden tile xl:top-6 xl:max-h-[calc(100dvh-3rem)]"
		>
			<header className="flex items-start gap-2 border-b py-2 pr-2 pl-3">
				<div className="min-w-0 flex-1 py-1">{props.title}</div>
				{props.actions}
				<Button variant="ghost" size="icon-lg" aria-label="Close" onClick={props.onClose}>
					<X aria-hidden />
				</Button>
			</header>
			<div className="min-h-0 flex-1 overflow-y-auto">{props.children}</div>
		</aside>
	)
}

export function EmptyDetailPanel(props: { children: ReactNode }) {
	return (
		<aside className="sticky top-[calc(2.8125rem+1rem)] flex min-h-48 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground xl:top-6">
			{props.children}
		</aside>
	)
}
