import { createFileRoute } from "@tanstack/react-router"
import { DayStrip } from "@/features/day/components/day-strip"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/day")({
	component: DayPage,
})

function DayPage() {
	return (
		<PanelBoundary>
			<DayStrip />
		</PanelBoundary>
	)
}
