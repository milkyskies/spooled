import { QueryErrorResetBoundary } from "@tanstack/react-query"
import { type ReactNode, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { Button } from "@/features/shared/ui/button"

interface PanelBoundaryProps {
	children: ReactNode
}

function PanelLoading() {
	return <div className="h-24 animate-pulse rounded-md bg-muted" />
}

export function PanelBoundary(props: PanelBoundaryProps) {
	return (
		<QueryErrorResetBoundary>
			{(query) => (
				<ErrorBoundary
					onReset={query.reset}
					fallbackRender={(fallback) => (
						<div className="flex flex-col items-start gap-2 rounded-md border border-destructive/40 p-3 text-sm">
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
