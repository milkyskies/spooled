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

// The day across the top, then the queue and what waits on the owner. The printer lives in the rail, so the print shows here only on a screen too narrow for the rail.
function NowPage() {
	return (
		<div className="flex flex-col gap-8">
			<PanelBoundary>
				<DayStrip />
			</PanelBoundary>
			<div className="grid items-start gap-8 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:grid-cols-[minmax(0,1fr)_20rem]">
				<div className="xl:hidden">
					<PanelBoundary>
						<PrintingNow />
					</PanelBoundary>
				</div>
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
				<Panel title="Needs you" className="gap-6 lg:col-span-2 xl:col-span-1">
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
