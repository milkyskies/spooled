import { QueryErrorResetBoundary } from "@tanstack/react-query"
import { type ReactNode, Suspense } from "react"
import { ErrorBoundary } from "react-error-boundary"
import { FailureNotice } from "@/features/shared/components/failure-notice"

interface PanelBoundaryProps {
	failure?: string
	// What stands in while the panel loads, for a place too small for the default tile.
	loading?: ReactNode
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
						<FailureNotice
							error={fallback.error}
							{...(props.failure === undefined ? {} : { what: props.failure })}
							onRetry={fallback.resetErrorBoundary}
						/>
					)}
				>
					<Suspense fallback={props.loading ?? <PanelLoading />}>{props.children}</Suspense>
				</ErrorBoundary>
			)}
		</QueryErrorResetBoundary>
	)
}
