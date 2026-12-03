import { Button } from "@/features/shared/ui/button"
import { canRetry } from "@/models/failure"
import { failureOfError } from "@/services/api/api-failure"

interface FailureNoticeProps {
	error: unknown
	// What did not happen, such as "The page did not load", said before the failure's own words.
	what?: string
	onRetry?: () => void
}

// Retry shows only for a safe failure, because any other must be fixed first or must not be sent twice.
export function FailureNotice(props: FailureNoticeProps) {
	const failure = failureOfError(props.error)

	return (
		<div role="alert" className="flex flex-col items-start gap-2 tile p-3 text-sm">
			{props.what && <p className="font-medium">{props.what}</p>}
			<p className="text-destructive">{failure.message}</p>
			{failure.fix && <p>{failure.fix}</p>}
			{props.onRetry && canRetry(failure) && (
				<Button variant="outline" onClick={props.onRetry}>
					Try again
				</Button>
			)}
		</div>
	)
}
