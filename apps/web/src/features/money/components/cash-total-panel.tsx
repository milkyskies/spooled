import { useSuspenseQuery } from "@tanstack/react-query"
import { OwnPrintsLine } from "@/features/money/components/own-prints-line"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import { getCashTotalQueryOptions } from "@/services/api/report/get-cash-total-query-options"

export function CashTotalPanel() {
	const { data: cash } = useSuspenseQuery(getCashTotalQueryOptions())

	const lines = [
		{ label: "In, after fees and postage", amount: formatYen(cash.inYen) },
		{ label: "Out", amount: `${cash.outYen > 0 ? "−" : ""}${formatYen(cash.outYen)}` },
	]

	return (
		<Panel title="All-time cash">
			<dl className="flex max-w-md flex-col tile px-4 py-2">
				{lines.map((line) => (
					<div
						key={line.label}
						className="flex items-baseline justify-between gap-3 border-b py-1.5"
					>
						<dt className="text-sm">{line.label}</dt>
						<dd className="text-sm font-medium">{line.amount}</dd>
					</div>
				))}
				<div className="flex items-baseline justify-between gap-3 pt-2">
					<dt className="type-heading">Total</dt>
					<dd className={cn("type-title", cash.netYen < 0 && "text-late")}>
						{formatYen(cash.netYen)}
					</dd>
				</div>
			</dl>
			<p className="text-xs text-muted-foreground">
				Everything bought counts at its full price. The year report spreads equipment over its
				years.
			</p>
			<PanelBoundary>
				<OwnPrintsLine />
			</PanelBoundary>
		</Panel>
	)
}
