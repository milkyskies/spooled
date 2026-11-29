import { createRootRoute, Outlet } from "@tanstack/react-router"
import { ApiKeyGate } from "@/features/access/components/api-key-gate"
import { AppProviders } from "@/features/shared/providers/app-providers"
import { Button } from "@/features/shared/ui/button"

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
			<h1 className="font-heading text-3xl font-bold uppercase">Something broke</h1>
			<pre className="overflow-auto rounded-md border border-destructive/40 p-3 text-sm">
				{props.error instanceof Error ? props.error.message : String(props.error)}
			</pre>
			<Button className="self-start" onClick={props.reset}>
				Try again
			</Button>
		</main>
	),
	notFoundComponent: () => (
		<main className="mx-auto flex max-w-2xl flex-col gap-2 p-6">
			<h1 className="font-heading text-3xl font-bold uppercase">Not here</h1>
			<p className="text-muted-foreground">No page at this address.</p>
		</main>
	),
})
