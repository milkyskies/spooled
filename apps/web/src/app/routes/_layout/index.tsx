import { createFileRoute } from "@tanstack/react-router"
import { DayStrip } from "@/features/day/components/day-strip"
import { ActionsNeedingYou } from "@/features/now/components/actions-needing-you"
import { LateEntries } from "@/features/now/components/late-entries"
import { NextUp } from "@/features/now/components/next-up"
import { OpenTasks } from "@/features/now/components/open-tasks"
import { OrdersToShip } from "@/features/now/components/orders-to-ship"
import { PrintingNow } from "@/features/now/components/printing-now"
import { OwedPanel } from "@/features/queue/components/owed-panel"
import { QueueBoard } from "@/features/queue/components/queue-board"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/")({
	component: NowPage,
})

// The day across the top, then the print, the queue and what waits on the owner, side by side on a desktop and stacked on a phone.
function NowPage() {
	return (
		<div className="flex flex-col gap-8">
			<PanelBoundary>
				<DayStrip />
			</PanelBoundary>
			<div className="grid items-start gap-8 lg:grid-cols-2 min-[87.5rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] min-[87.5rem]:gap-6">
				<PanelBoundary>
					<PrintingNow />
				</PanelBoundary>
				<Panel title="Next up">
					<PanelBoundary>
						<NextUp />
					</PanelBoundary>
					<PanelBoundary>
						<QueueBoard />
					</PanelBoundary>
					<PanelBoundary>
						<OwedPanel />
					</PanelBoundary>
				</Panel>
				<Panel title="Needs you" className="gap-6 lg:col-span-2 min-[87.5rem]:col-span-1">
					<PanelBoundary>
						<ActionsNeedingYou />
					</PanelBoundary>
					<PanelBoundary>
						<OrdersToShip />
					</PanelBoundary>
					<PanelBoundary>
						<LateEntries />
					</PanelBoundary>
					<PanelBoundary>
						<OpenTasks />
					</PanelBoundary>
				</Panel>
			</div>
		</div>
	)
}
