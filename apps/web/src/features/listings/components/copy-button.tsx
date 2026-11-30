import { Check, Copy } from "lucide-react"
import { useCopy } from "@/features/listings/use-copy"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface CopyButtonProps {
	label: string
	// Says which text is copied, because several buttons on the screen read the same.
	name: string
	text: string
	className?: string
}

const copyWording = { copied: "Copied", failed: "Not copied" } as const

export function CopyButton(props: CopyButtonProps) {
	const { state, copy } = useCopy()

	return (
		<Button
			className={cn(
				"min-w-32",
				state === "copied" && "bg-live hover:bg-live",
				state === "failed" && "bg-late hover:bg-late",
				props.className,
			)}
			onClick={() => void copy(props.text)}
		>
			{state === "copied" ? <Check aria-hidden strokeWidth={3} /> : <Copy aria-hidden />}
			<span aria-live="polite">
				{state === "idle" ? props.label : copyWording[state]}
				<span className="sr-only"> {props.name}</span>
			</span>
		</Button>
	)
}
