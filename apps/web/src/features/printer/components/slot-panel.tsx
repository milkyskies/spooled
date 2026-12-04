import { type ReactNode, useEffect } from "react"

interface SlotPanelProps {
	label: string
	onClose: () => void
	children: ReactNode
}

// A sheet at the bottom of a phone, where a thumb reaches it, and a panel at the right edge of a desktop, beside the tiles. Escape and a click outside close it.
export function SlotPanel(props: SlotPanelProps) {
	const { onClose } = props

	useEffect(() => {
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose()
		}

		document.addEventListener("keydown", closeOnEscape)

		return () => document.removeEventListener("keydown", closeOnEscape)
	}, [onClose])

	return (
		<div className="fixed inset-0 z-50 flex flex-col justify-end lg:flex-row">
			<button
				type="button"
				aria-label="Close"
				tabIndex={-1}
				className="absolute inset-0 cursor-default bg-foreground/30 lg:bg-foreground/10"
				onClick={onClose}
			/>
			<div
				role="dialog"
				aria-modal="true"
				aria-label={props.label}
				className="relative flex max-h-[85vh] flex-col gap-3 overflow-y-auto rounded-t-xl border-t bg-background p-4 pb-8 lg:ml-auto lg:h-full lg:max-h-none lg:w-[26rem] lg:rounded-none lg:border-t-0 lg:border-l lg:p-5 lg:shadow-none"
			>
				{props.children}
			</div>
		</div>
	)
}
