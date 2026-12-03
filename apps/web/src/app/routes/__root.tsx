import { createRootRoute, Outlet } from "@tanstack/react-router"
import { ApiKeyGate } from "@/features/access/components/api-key-gate"
import { FailureNotice } from "@/features/shared/components/failure-notice"
import { AppProviders } from "@/features/shared/providers/app-providers"

export const Route = createRootRoute({
	component: () => (
		<AppProviders>
			<ApiKeyGate>
				<Outlet />
			</ApiKeyGate>
		</AppProviders>
	),
	errorComponent: (props) => (
		<main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
			<h1 className="type-large">This page did not load</h1>
			<FailureNotice error={props.error} onRetry={props.reset} />
		</main>
	),
	notFoundComponent: () => (
		<main className="mx-auto flex max-w-2xl flex-col gap-2 p-6">
			<h1 className="type-large">Not here</h1>
			<p className="text-muted-foreground">No page at this address.</p>
		</main>
	),
})
