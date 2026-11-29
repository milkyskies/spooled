import type { MarginRow } from "@/features/money/margins"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"

interface MarginTableProps {
	rows: ReadonlyArray<MarginRow>
	keyHeading: string
	salesHeading: string
	unknownNoun: { one: string; many: string }
	label: (key: string) => string
}

const marginPercent = (row: MarginRow) => {
	if (row.marginYen === undefined || row.knownSalesYen <= 0) return "—"

	return `${Math.round((row.marginYen / row.knownSalesYen) * 100)}%`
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
						<th className="hidden py-2 pr-3 text-right font-normal sm:table-cell">
							{props.salesHeading}
						</th>
						<th className="py-2 pr-3 text-right font-normal">Margin</th>
						<th className="py-2 text-right font-normal">%</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{props.rows.map((row) => (
						<tr key={row.key}>
							<td className="py-2 pr-3 font-medium">
								{props.label(row.key)}
								{row.unknownCount > 0 && (
									<span className="block text-xs font-normal text-late">
										{row.unknownCount}{" "}
										{row.unknownCount === 1 ? props.unknownNoun.one : props.unknownNoun.many}{" "}
										without cost, left out
									</span>
								)}
							</td>
							<td className="py-2 pr-3 text-right">{row.units}</td>
							<td className="hidden py-2 pr-3 text-right sm:table-cell">
								{formatYen(row.salesYen)}
							</td>
							<td
								className={cn(
									"py-2 pr-3 text-right font-semibold",
									row.marginYen !== undefined && row.marginYen < 0 && "text-late",
								)}
							>
								{row.marginYen === undefined ? "—" : formatYen(row.marginYen)}
							</td>
							<td className="py-2 text-right whitespace-nowrap text-muted-foreground">
								{marginPercent(row)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}
