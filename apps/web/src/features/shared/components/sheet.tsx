import type { ReactNode } from "react"

interface SheetProps {
	label: string
	children: ReactNode
}

// A panel pinned to the bottom of the screen, where a thumb reaches it on a phone held in one hand.
export function Sheet(props: SheetProps) {
	return (
		<div className="fixed inset-0 z-50 flex flex-col justify-end bg-foreground/30">
			<div
				role="dialog"
				aria-modal="true"
				aria-label={props.label}
				className="flex max-h-[85vh] flex-col gap-3 overflow-y-auto rounded-t-xl border-t bg-background p-4 pb-8"
			>
				{props.children}
			</div>
		</div>
	)
}
