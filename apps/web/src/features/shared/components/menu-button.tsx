import { Dialog } from "@base-ui/react/dialog"
import { Menu, X } from "lucide-react"
import { type MouseEvent, type ReactNode, useState } from "react"
import { Button } from "@/features/shared/ui/button"

interface MenuButtonProps {
	children: ReactNode
}

// The sidebar on a narrow screen: a button that slides the same links in from the left.
export function MenuButton(props: MenuButtonProps) {
	const [open, setOpen] = useState(false)

	// Choosing a screen closes the menu, as the links inside cannot reach this state.
	const closeOnLink = (event: MouseEvent<HTMLDivElement>) => {
		if (event.target instanceof Element && event.target.closest("a") !== null) setOpen(false)
	}

	return (
		<Dialog.Root open={open} onOpenChange={setOpen}>
			<Dialog.Trigger
				render={
					<Button
						variant="ghost"
						size="icon"
						className="-ml-2 size-11 lg:hidden"
						aria-label="Menu"
					/>
				}
			>
				<Menu aria-hidden className="size-5" />
			</Dialog.Trigger>
			<Dialog.Portal>
				<Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
				<Dialog.Popup
					aria-label="Screens"
					onClick={closeOnLink}
					className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col gap-6 overflow-y-auto border-r bg-card px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
				>
					<div className="flex items-center justify-between pl-2.5">
						<Dialog.Title className="type-large font-semibold">spooled</Dialog.Title>
						<Dialog.Close
							render={<Button variant="ghost" size="icon" className="size-11" aria-label="Close" />}
						>
							<X aria-hidden className="size-5" />
						</Dialog.Close>
					</div>
					{props.children}
				</Dialog.Popup>
			</Dialog.Portal>
		</Dialog.Root>
	)
}
