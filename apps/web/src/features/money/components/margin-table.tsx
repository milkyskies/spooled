import type { MarginRow } from "@/features/money/margins"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"

interface MarginTableProps {
	rows: ReadonlyArray<MarginRow>
	keyHeading: string
	label: (key: string) => string
}

export function MarginTable(props: MarginTableProps) {
	if (props.rows.length === 0) {
		return <p className="text-sm text-muted-foreground">No sales in this year.</p>
	}

	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-left text-xs uppercase text-muted-foreground">
						<th className="py-2 pr-3 font-normal">{props.keyHeading}</th>
						<th className="py-2 pr-3 text-right font-normal">Units</th>
						<th className="hidden py-2 pr-3 text-right font-normal sm:table-cell">Net</th>
						<th className="py-2 pr-3 text-right font-normal">Margin</th>
						<th className="py-2 text-right font-normal">%</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{props.rows.map((row) => (
						<tr key={row.key}>
							<td className="py-2 pr-3 font-medium">
								{props.label(row.key)}
								{row.unknownOrders > 0 && (
									<span className="ml-2 text-xs text-late">
										{row.unknownOrders} {row.unknownOrders === 1 ? "order" : "orders"} without cost
									</span>
								)}
							</td>
							<td className="py-2 pr-3 text-right">{row.units}</td>
							<td className="hidden py-2 pr-3 text-right sm:table-cell">{formatYen(row.netYen)}</td>
							<td
								className={cn(
									"py-2 pr-3 text-right font-semibold",
									row.marginYen < 0 && "text-late",
								)}
							>
								{formatYen(row.marginYen)}
							</td>
							<td className="py-2 text-right whitespace-nowrap text-muted-foreground">
								{row.netYen > 0 ? `${Math.round((row.marginYen / row.netYen) * 100)}%` : "—"}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}
