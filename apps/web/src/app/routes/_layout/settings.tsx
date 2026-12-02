import { createFileRoute } from "@tanstack/react-router"
import { Alerts } from "@/features/alerts/components/alerts"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/settings")({
	component: SettingsPage,
})

function SettingsPage() {
	return (
		<PanelBoundary>
			<Alerts />
		</PanelBoundary>
	)
}
