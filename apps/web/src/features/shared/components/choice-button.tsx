import { Check } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface ChoiceButtonProps {
	pressed: boolean
	waiting?: boolean
	className?: string
	pressedClassName?: string
	onClick: () => void
	children: ReactNode
}

export function ChoiceButton(props: ChoiceButtonProps) {
	return (
		<Button
			variant="ghost"
			aria-pressed={props.pressed}
			aria-disabled={props.waiting || undefined}
			className={cn(
				"gap-1 px-1 text-muted-foreground focus-visible:z-10",
				props.className,
				props.pressed && [
					"bg-selected text-selected-foreground hover:bg-selected hover:text-selected-foreground",
					props.pressedClassName,
				],
			)}
			onClick={props.onClick}
		>
			{props.pressed && <Check aria-hidden strokeWidth={2.5} />}
			{props.children}
		</Button>
	)
}
