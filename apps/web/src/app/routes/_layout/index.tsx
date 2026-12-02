import { createFileRoute } from "@tanstack/react-router"
import { ActionsNeedingYou } from "@/features/now/components/actions-needing-you"
import { FittedPanel } from "@/features/now/components/fitted-panel"
import { LateEntries } from "@/features/now/components/late-entries"
import { NextUp } from "@/features/now/components/next-up"
import { OrdersToShip } from "@/features/now/components/orders-to-ship"
import { PrinterCard } from "@/features/now/components/printer-card"
import { OwedPanel } from "@/features/queue/components/owed-panel"
import { QueueBoard } from "@/features/queue/components/queue-board"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"

export const Route = createFileRoute("/_layout/")({
	component: NowPage,
})

function NowPage() {
	return (
		<div className="grid gap-8 lg:grid-cols-[minmax(22rem,26rem)_1fr] lg:gap-10">
			<div className="flex flex-col gap-7">
				<PanelBoundary>
					<ActionsNeedingYou />
				</PanelBoundary>
				<PanelBoundary>
					<PrinterCard />
				</PanelBoundary>
				<PanelBoundary>
					<FittedPanel />
				</PanelBoundary>
				<PanelBoundary>
					<NextUp />
				</PanelBoundary>
				<PanelBoundary>
					<LateEntries />
				</PanelBoundary>
				<PanelBoundary>
					<OrdersToShip />
				</PanelBoundary>
			</div>
			<PanelBoundary>
				<QueueBoard />
			</PanelBoundary>
			<PanelBoundary>
				<OwedPanel />
			</PanelBoundary>
		</div>
	)
}
