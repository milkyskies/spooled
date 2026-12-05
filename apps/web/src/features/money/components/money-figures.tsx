import { useSuspenseQueries } from "@tanstack/react-query"
import { useState } from "react"
import { OwnPrintsLine } from "@/features/money/components/own-prints-line"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import { downloadYearReportCsv } from "@/services/api/report/download-year-report-csv"
import { getCashTotalQueryOptions } from "@/services/api/report/get-cash-total-query-options"
import { getYearReportQueryOptions } from "@/services/api/report/get-year-report-query-options"

interface MoneyFiguresProps {
	year: number
}

interface FigureProps {
	label: string
	amount: number
	deducted?: boolean
	total?: boolean
	children?: React.ReactNode
}

type Download =
	| { readonly kind: "idle" }
	| { readonly kind: "busy" }
	| { readonly kind: "failed"; readonly error: unknown }

const signed = (amount: number, deducted: boolean) =>
	`${deducted && amount > 0 ? "−" : ""}${formatYen(amount)}`

function Figure(props: FigureProps) {
	return (
		<div
			className={cn(
				"flex min-w-0 flex-col gap-0.5 bg-card px-3 py-2.5",
				props.total && "bg-muted/50",
			)}
		>
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd
				className={cn(
					"tabular-nums whitespace-nowrap",
					props.total ? "type-title" : "text-base font-medium",
					props.total && props.amount < 0 && "text-late",
				)}
			>
				{signed(props.amount, props.deducted ?? false)}
			</dd>
			{props.children}
		</div>
	)
}

// The all-time cash total and the chosen year's report, as one row of figures across the page.
export function MoneyFigures(props: MoneyFiguresProps) {
	const [cashQuery, reportQuery] = useSuspenseQueries({
		queries: [getCashTotalQueryOptions(), getYearReportQueryOptions(props.year)],
	})
	const cash = cashQuery.data
	const report = reportQuery.data
	const [download, setDownload] = useState<Download>({ kind: "idle" })

	const yearLines = [
		{ label: "Revenue", amount: report.revenueYen, deducted: false },
		{ label: "Platform fees", amount: report.platformFeesYen, deducted: true },
		{ label: "Postage", amount: report.postageYen, deducted: true },
		{ label: "Spool purchases", amount: report.spoolPurchasesYen, deducted: true },
		{ label: "Expenses", amount: report.expensesYen, deducted: true },
		{ label: "Depreciation", amount: report.depreciationYen, deducted: true },
	]

	const startDownload = async () => {
		setDownload({ kind: "busy" })

		await downloadYearReportCsv(props.year).then(
			() => setDownload({ kind: "idle" }),
			(error: unknown) => setDownload({ kind: "failed", error }),
		)
	}

	return (
		<section aria-label="Figures" className="@container flex flex-col gap-2">
			<div className="flex items-center justify-between gap-3">
				<h2 className="type-heading">Year report {report.year} and all-time cash</h2>
				<Button
					variant="outline"
					size="sm"
					disabled={download.kind === "busy"}
					onClick={startDownload}
				>
					Download CSV
				</Button>
			</div>
			<dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border @xl:grid-cols-4 @5xl:grid-cols-8">
				<Figure label="All-time cash" amount={cash.netYen} total>
					<span className="text-xs text-muted-foreground tabular-nums">
						In {formatYen(cash.inYen)} · Out {signed(cash.outYen, true)}
					</span>
				</Figure>
				<Figure label={`Profit ${report.year}`} amount={report.profitYen} total />
				{yearLines.map((line) => (
					<Figure key={line.label} {...line} />
				))}
			</dl>
			{download.kind === "failed" && (
				<p className="text-sm text-late">
					{problemText("The CSV did not download", download.error)}
				</p>
			)}
			<p className="text-xs text-muted-foreground">
				All-time cash counts money in after fees and postage, and everything bought at its full
				price. The year report spreads equipment over its years.
			</p>
			<div className="grid gap-3 @xl:grid-cols-2">
				<div className="flex flex-col gap-1">
					<p className="text-xs text-muted-foreground">All time</p>
					<PanelBoundary>
						<OwnPrintsLine />
					</PanelBoundary>
				</div>
				<div className="flex flex-col gap-1">
					<p className="text-xs text-muted-foreground">In {report.year}</p>
					<PanelBoundary>
						<OwnPrintsLine year={props.year} />
					</PanelBoundary>
				</div>
			</div>
		</section>
	)
}
