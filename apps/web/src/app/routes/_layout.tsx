import { createFileRoute, Outlet } from "@tanstack/react-router"
import { LostPhoneNotice } from "@/features/alerts/components/lost-phone-notice"
import { AppNav } from "@/features/shared/components/app-nav"
import { Button } from "@/features/shared/ui/button"
import { apiKeyStore } from "@/services/api/api-key"

export const Route = createFileRoute("/_layout")({
	component: LayoutComponent,
})

function LayoutComponent() {
	return (
		<div className="flex min-h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
			<header className="border-b pt-[env(safe-area-inset-top)]">
				<div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-6 px-4 lg:px-6">
					<span className="order-first type-large font-semibold">spooled</span>
					<AppNav />
					<Button
						variant="ghost"
						className="order-2 ml-auto shrink-0 text-muted-foreground sm:order-3"
						onClick={() => apiKeyStore.forget()}
					>
						Forget key
					</Button>
				</div>
			</header>
			<main className="mx-auto w-full max-w-[1680px] flex-1 px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:px-6">
				<LostPhoneNotice />
				<Outlet />
			</main>
		</div>
	)
}
