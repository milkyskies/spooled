import { Plus } from "lucide-react"
import { type ReactNode, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface AddButtonProps {
	label: string
	className?: string | undefined
	// The form that takes the button's place.
	children: (close: () => void) => ReactNode
}

export function AddButton(props: AddButtonProps) {
	const [open, setOpen] = useState(false)

	if (open) return props.children(() => setOpen(false))

	return (
		<Button variant="outline" className={cn(props.className)} onClick={() => setOpen(true)}>
			<Plus aria-hidden />
			{props.label}
		</Button>
	)
}
