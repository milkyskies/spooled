import { createFileRoute } from "@tanstack/react-router"
import { Alerts } from "@/features/alerts/components/alerts"
import { Assistants } from "@/features/assistants/components/assistants"
import { OwnerHoursPanel } from "@/features/queue/components/owner-hours-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/settings")({
	component: SettingsPage,
})

function SettingsPage() {
	return (
		<div className="flex flex-col gap-6">
			<PanelBoundary>
				<OwnerHoursPanel />
			</PanelBoundary>
			<PanelBoundary>
				<Alerts />
			</PanelBoundary>
			<PanelBoundary>
				<Assistants />
			</PanelBoundary>
		</div>
	)
}
