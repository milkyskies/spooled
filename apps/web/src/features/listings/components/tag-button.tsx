import { Check } from "lucide-react"
import { useCopy } from "@/features/listings/use-copy"
import { Button } from "@/features/shared/ui/button"
import { cn } from "@/lib/utils"

interface TagButtonProps {
	tag: string
}

// A shop's form takes tags one at a time, so one tap copies one tag.
export function TagButton(props: TagButtonProps) {
	const { state, copy } = useCopy()

	return (
		<Button
			variant="outline"
			lang="ja"
			className={cn(
				"h-auto min-h-11 max-w-full shrink gap-1 px-3 text-left whitespace-normal wrap-anywhere",
				state === "copied" && "border-live bg-live text-primary-foreground hover:bg-live",
				state === "failed" && "border-late text-late",
			)}
			onClick={() => void copy(props.tag)}
		>
			{state === "copied" && <Check aria-hidden strokeWidth={3} />}
			<span aria-live="polite">
				{props.tag}
				{state === "copied" && <span className="sr-only"> copied</span>}
				{state === "failed" && ", not copied"}
			</span>
		</Button>
	)
}
