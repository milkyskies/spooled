import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { OwnPrintsLine } from "@/features/money/components/own-prints-line"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { formatYen } from "@/lib/format"
import { cn } from "@/lib/utils"
import { downloadYearReportCsv } from "@/services/api/report/download-year-report-csv"
import { getYearReportQueryOptions } from "@/services/api/report/get-year-report-query-options"

interface YearReportTableProps {
	year: number
}

export function YearReportTable(props: YearReportTableProps) {
	const { data: report } = useSuspenseQuery(getYearReportQueryOptions(props.year))
	const [download, setDownload] = useState<
		| { readonly kind: "idle" }
		| { readonly kind: "busy" }
		| { readonly kind: "failed"; readonly error: unknown }
	>({ kind: "idle" })

	const lines = [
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
		<Panel
			title={`Year report ${report.year}`}
			aside={
				<Button variant="outline" disabled={download.kind === "busy"} onClick={startDownload}>
					Download CSV
				</Button>
			}
		>
			<dl className="flex max-w-md flex-col tile px-4 py-2">
				{lines.map((line) => (
					<div
						key={line.label}
						className="flex items-baseline justify-between gap-3 border-b py-1.5"
					>
						<dt className="text-sm">{line.label}</dt>
						<dd className="text-sm font-medium">
							{line.deducted && line.amount > 0 ? "−" : ""}
							{formatYen(line.amount)}
						</dd>
					</div>
				))}
				<div className="flex items-baseline justify-between gap-3 pt-2">
					<dt className="type-heading">Profit</dt>
					<dd className={cn("type-title", report.profitYen < 0 && "text-late")}>
						{formatYen(report.profitYen)}
					</dd>
				</div>
			</dl>
			<PanelBoundary>
				<OwnPrintsLine year={props.year} />
			</PanelBoundary>
			{download.kind === "failed" && (
				<p className="text-sm text-late">
					{problemText("The CSV did not download", download.error)}
				</p>
			)}
		</Panel>
	)
}
