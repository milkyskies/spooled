import { createFileRoute } from "@tanstack/react-router"
import { Assistants } from "@/features/assistants/components/assistants"
import { Alerts } from "@/features/alerts/components/alerts"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/settings")({
	component: SettingsPage,
})

function SettingsPage() {
	return (
		<div className="flex flex-col gap-6">
			<PanelBoundary>
				<Alerts />
			</PanelBoundary>
			<PanelBoundary>
				<Assistants />
			</PanelBoundary>
		</div>
	)
}
