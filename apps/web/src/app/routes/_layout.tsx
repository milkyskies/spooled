import { createFileRoute, Outlet } from "@tanstack/react-router"
import { LostPhoneNotice } from "@/features/alerts/components/lost-phone-notice"
import { CameraProvider } from "@/features/now/camera-context"
import { PrinterRail } from "@/features/printer/components/printer-rail"
import { PrinterStrip } from "@/features/printer/components/printer-strip"
import { AppNav } from "@/features/shared/components/app-nav"
import { MenuButton } from "@/features/shared/components/menu-button"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { Button } from "@/features/shared/ui/button"
import { apiKeyStore } from "@/services/api/api-key"

export const Route = createFileRoute("/_layout")({
	component: LayoutComponent,
})

function ForgetKey() {
	return (
		<Button
			variant="ghost"
			className="justify-start px-2.5 text-muted-foreground lg:h-8"
			onClick={() => apiKeyStore.forget()}
		>
			Forget key
		</Button>
	)
}

// The outer column carries the grey down the whole page, and the links inside stay in view as it scrolls.
function Sidebar() {
	return (
		<div className="hidden w-52 shrink-0 border-r bg-card lg:block">
			<aside className="sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-4">
				<span className="px-2.5 type-large font-semibold">spooled</span>
				<AppNav />
				<ForgetKey />
			</aside>
		</div>
	)
}

// Under the rail's width the printer folds into a strip at the top, and under the sidebar's the screens go behind a menu button.
function TopBar() {
	return (
		<header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background px-4 pt-[env(safe-area-inset-top)] lg:px-8 xl:hidden">
			<MenuButton>
				<AppNav />
				<ForgetKey />
			</MenuButton>
			<span className="hidden type-large font-semibold sm:inline lg:hidden">spooled</span>
			<PanelBoundary loading={<span className="h-11 flex-1" />}>
				<PrinterStrip />
			</PanelBoundary>
		</header>
	)
}

function Rail() {
	return (
		<aside className="sticky top-0 hidden h-dvh w-72 shrink-0 overflow-y-auto border-l pt-[env(safe-area-inset-top)] xl:block">
			<PrinterRail />
		</aside>
	)
}

function LayoutComponent() {
	return (
		<CameraProvider>
			<div className="flex min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
				<Sidebar />
				<div className="flex min-w-0 flex-1 flex-col">
					<TopBar />
					<main className="flex w-full flex-1 flex-col gap-5 px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:px-8 lg:pt-6">
						<LostPhoneNotice />
						<Outlet />
					</main>
				</div>
				<Rail />
			</div>
		</CameraProvider>
	)
}
