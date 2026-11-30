import { useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"
import { OwnPrintsLine } from "@/features/money/components/own-prints-line"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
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
	const [download, setDownload] = useState<"idle" | "busy" | "failed">("idle")

	const lines = [
		{ label: "Revenue", amount: report.revenueYen, deducted: false },
		{ label: "Platform fees", amount: report.platformFeesYen, deducted: true },
		{ label: "Postage", amount: report.postageYen, deducted: true },
		{ label: "Spool purchases", amount: report.spoolPurchasesYen, deducted: true },
		{ label: "Expenses", amount: report.expensesYen, deducted: true },
		{ label: "Depreciation", amount: report.depreciationYen, deducted: true },
	]

	const startDownload = async () => {
		setDownload("busy")

		try {
			await downloadYearReportCsv(props.year)
			setDownload("idle")
		} catch {
			setDownload("failed")
		}
	}

	return (
		<Panel
			title={`Year report ${report.year}`}
			aside={
				<Button variant="outline" disabled={download === "busy"} onClick={startDownload}>
					Download CSV
				</Button>
			}
		>
			<dl className="flex max-w-md flex-col bg-ticket px-4 py-2 text-ticket-foreground shadow-[0_1px_0_rgb(0_0_0/0.15),0_6px_14px_-8px_rgb(0_0_0/0.45)]">
				{lines.map((line) => (
					<div
						key={line.label}
						className="flex items-baseline justify-between gap-3 border-b border-dashed border-ticket-foreground/25 py-1.5"
					>
						<dt className="text-sm">{line.label}</dt>
						<dd className="text-sm font-medium">
							{line.deducted && line.amount > 0 ? "−" : ""}
							{formatYen(line.amount)}
						</dd>
					</div>
				))}
				<div className="flex items-baseline justify-between gap-3 pt-2">
					<dt className="font-heading text-xl font-bold uppercase">Profit</dt>
					<dd
						className={cn("font-heading text-2xl font-bold", report.profitYen < 0 && "text-late")}
					>
						{formatYen(report.profitYen)}
					</dd>
				</div>
			</dl>
			<PanelBoundary>
				<OwnPrintsLine year={props.year} />
			</PanelBoundary>
			{download === "failed" && (
				<p className="text-sm text-late">The CSV did not download. Try again.</p>
			)}
		</Panel>
	)
}
