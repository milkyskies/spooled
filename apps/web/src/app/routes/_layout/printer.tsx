import { createFileRoute } from "@tanstack/react-router"
import { AmsPanel } from "@/features/printer/components/ams-panel"
import { DevicePanel } from "@/features/printer/components/device-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/printer")({
	component: PrinterPage,
})

function PrinterPage() {
	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
			<PanelBoundary>
				<AmsPanel />
			</PanelBoundary>
			<PanelBoundary>
				<DevicePanel />
			</PanelBoundary>
		</div>
	)
}
