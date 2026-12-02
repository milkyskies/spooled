import { useSuspenseQueries } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
	apartLabel,
	gapText,
	hoursText,
	monthLabel,
	rateText,
	runsText,
} from "@/features/prints/statistics-wording"
import { Panel } from "@/features/shared/components/panel"
import { formatGrams } from "@/lib/format"
import type { RunTotals } from "@/models/print-statistics"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPrintStatisticsQueryOptions } from "@/services/api/report/get-print-statistics-query-options"

interface StatisticsBoardProps {
	year: number | undefined
}

function TotalsRow(props: { title: string; totals: RunTotals }) {
	const { title, totals } = props
	const gap = gapText(totals)

	return (
		<li className="flex flex-col gap-0.5 px-3 py-3">
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 font-medium wrap-anywhere">{title}</span>
				<span className="shrink-0 text-sm tabular-nums">{rateText(totals)}</span>
			</div>
			<p className="text-sm text-muted-foreground">{runsText(totals)}</p>
			<p className="text-sm text-muted-foreground tabular-nums">
				{formatGrams(totals.grams)} · {hoursText(totals.minutes)}
			</p>
			{gap && <p className="text-xs text-muted-foreground">{gap}</p>}
		</li>
	)
}

export function StatisticsBoard(props: StatisticsBoardProps) {
	const [statistics, designs] = useSuspenseQueries({
		queries: [getPrintStatisticsQueryOptions(props.year), getDesignsQueryOptions()],
	})
	const data = statistics.data
	const designNames = new Map(designs.data.map((design) => [design.slug, design.name]))

	if (data.stock.runs === 0 && data.apart.length === 0) {
		return <p className="text-sm text-muted-foreground">No prints recorded for this time.</p>
	}

	return (
		<div className="flex max-w-3xl flex-col gap-6">
			<Panel title="Stock prints">
				<ul className="tile">
					<TotalsRow title="All stock prints" totals={data.stock} />
				</ul>
			</Panel>
			{data.apart.length > 0 && (
				<Panel title="Kept apart">
					<ul className="divide-y overflow-hidden tile">
						{data.apart.map((row) => (
							<TotalsRow key={row.kind} title={apartLabel(row.kind)} totals={row.totals} />
						))}
					</ul>
				</Panel>
			)}
			{data.months.length > 0 && (
				<Panel title="By month">
					<ul className="divide-y overflow-hidden tile">
						{data.months.map((row) => (
							<TotalsRow key={row.month} title={monthLabel(row.month)} totals={row.totals} />
						))}
					</ul>
				</Panel>
			)}
			{data.designs.length > 0 && (
				<Panel title="By design">
					<ul className="divide-y overflow-hidden tile">
						{data.designs.map((row) => (
							<TotalsRow
								key={row.designSlug ?? "none"}
								title={
									row.designSlug === undefined
										? "No design"
										: (designNames.get(row.designSlug) ?? row.designSlug)
								}
								totals={row.totals}
							/>
						))}
					</ul>
				</Panel>
			)}
			{data.filaments.length > 0 && (
				<Panel title="By filament">
					<ul className="divide-y overflow-hidden tile">
						{data.filaments.map((row) => (
							<li
								key={row.filamentKey}
								className="flex items-baseline justify-between gap-3 px-3 py-3"
							>
								<span className="min-w-0 font-medium wrap-anywhere">{row.filamentKey}</span>
								<span className="shrink-0 text-sm tabular-nums">
									{formatGrams(row.grams)} · {row.runs} {row.runs === 1 ? "run" : "runs"}
								</span>
							</li>
						))}
					</ul>
				</Panel>
			)}
			<Link
				to="/prints"
				className="flex min-h-11 w-fit items-center text-sm font-medium hover:underline"
			>
				All prints
			</Link>
		</div>
	)
}
