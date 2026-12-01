import { QueryErrorResetBoundary } from "@tanstack/react-query"
import { type ReactNode, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { Button } from "@/features/shared/ui/button"

interface PanelBoundaryProps {
	failure?: string
	children: ReactNode
}

function PanelLoading() {
	return <div className="h-24 tile animate-pulse" />
}

export function PanelBoundary(props: PanelBoundaryProps) {
	return (
		<QueryErrorResetBoundary>
			{(query) => (
				<ErrorBoundary
					onReset={query.reset}
					fallbackRender={(fallback) => (
						<div className="flex flex-col items-start gap-2 tile p-3 text-sm">
							{props.failure && <p className="font-medium">{props.failure}</p>}
							<p className="text-destructive">
								{fallback.error instanceof Error ? fallback.error.message : String(fallback.error)}
							</p>
							<Button variant="outline" onClick={fallback.resetErrorBoundary}>
								Try again
							</Button>
						</div>
					)}
				>
					<Suspense fallback={<PanelLoading />}>{props.children}</Suspense>
				</ErrorBoundary>
			)}
		</QueryErrorResetBoundary>
	)
}
