import { createFileRoute } from "@tanstack/react-router"
import { FittedPanel } from "@/features/now/components/fitted-panel"
import { AmsPanel } from "@/features/printer/components/ams-panel"
import { DevicePanel } from "@/features/printer/components/device-panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/printer")({
	component: PrinterPage,
})

function PrinterPage() {
	return (
		<div className="flex flex-col gap-8 [&_button:enabled]:cursor-pointer">
			<PanelBoundary>
				<AmsPanel />
			</PanelBoundary>
			<div className="grid gap-8 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
				<PanelBoundary>
					<DevicePanel />
				</PanelBoundary>
				<PanelBoundary>
					<FittedPanel />
				</PanelBoundary>
			</div>
		</div>
	)
}
