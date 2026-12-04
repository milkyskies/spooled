import { Check, LoaderCircle, TriangleAlert } from "lucide-react"
import type { SlotPrinterState } from "@/features/printer/slot-state"
import { failureWords } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"
import type { Failure } from "@/models/failure"

interface StateLineProps {
	state: SlotPrinterState
}

export function StateLine(props: StateLineProps) {
	switch (props.state.kind) {
		case "setting":
			return (
				<span className="flex items-center gap-1 text-sm text-muted-foreground">
					<LoaderCircle aria-hidden className="size-4 animate-spin" />
					Setting…
				</span>
			)
		case "set":
			return (
				<span className="flex items-center gap-1 text-sm text-live">
					<Check aria-hidden className="size-4" />
					On printer
				</span>
			)
		case "failed":
			return (
				<span className="flex items-center gap-1 text-sm font-medium text-late">
					<TriangleAlert aria-hidden className="size-4" />
					Not set
				</span>
			)
		case "differs":
			return (
				<span className="text-sm text-muted-foreground">
					Printer shows {props.state.reported ?? "nothing"}
				</span>
			)
		case "none":
			return null
		default: {
			const _exhaustive: never = props.state

			return _exhaustive
		}
	}
}

interface SlotFailureProps {
	title?: string
	failure: Failure
	// Undefined when retrying is not safe, and then no Retry shows.
	onRetry: (() => void) | undefined
}

export function SlotFailure(props: SlotFailureProps) {
	return (
		<div
			role="alert"
			className="flex flex-col gap-1 rounded-lg border border-late/40 p-3 text-sm text-late"
		>
			<p className="font-medium">
				{props.title === undefined ? "" : `${props.title}: `}
				{failureWords(props.failure)}
			</p>
			{props.failure.fix !== undefined && <p>{props.failure.fix}</p>}
			{props.onRetry !== undefined && (
				<Button
					variant="outline"
					className="mt-1 h-14 w-full text-base lg:h-10 lg:w-auto lg:self-start lg:text-sm"
					onClick={props.onRetry}
				>
					Retry{props.title === undefined ? "" : ` ${props.title}`}
				</Button>
			)}
		</div>
	)
}
