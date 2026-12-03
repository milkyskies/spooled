import type { ReactNode } from "react"
import { failureWords, type StudioButtonState } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"

interface StudioButtonProps {
	label: ReactNode
	pendingLabel: string
	state: StudioButtonState
	onPress: () => void
	onRetry: () => void
	variant?: "default" | "outline" | "destructive"
}

export function StudioButton(props: StudioButtonProps) {
	const { state } = props

	if (state.kind === "hidden") return null

	const pending = state.kind === "pending"
	const disabled = pending || (state.kind === "ready" && state.disabled)

	return (
		<div className="flex flex-col gap-2">
			<Button
				variant={props.variant ?? "outline"}
				className="h-14 w-full text-base whitespace-normal"
				disabled={disabled}
				onClick={props.onPress}
			>
				{pending ? props.pendingLabel : props.label}
			</Button>
			{state.kind === "done" && (
				<p role="status" className="text-sm text-muted-foreground">
					{state.words}
				</p>
			)}
			{state.kind === "refused" && (
				<p role="alert" className="text-sm font-medium text-late">
					{state.words}
				</p>
			)}
			{state.kind === "failed" && (
				<div role="alert" className="flex flex-col gap-1 text-sm text-late">
					<p className="font-medium">{failureWords(state.failure)}</p>
					{state.failure.fix !== undefined && <p>{state.failure.fix}</p>}
					{state.retry && (
						<Button variant="outline" className="h-14 w-full text-base" onClick={props.onRetry}>
							Retry
						</Button>
					)}
				</div>
			)}
		</div>
	)
}
