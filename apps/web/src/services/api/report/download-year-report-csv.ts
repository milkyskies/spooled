import { reportsGetYearReport } from "@/services/api/_generated/spooled"
import { unreadableAnswer } from "@/services/api/api-failure"

export const downloadYearReportCsv = async (year: number) => {
	const csv = await reportsGetYearReport(String(year), { format: "csv" })

	if (typeof csv !== "string") return unreadableAnswer(csv)

	const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
	const link = document.createElement("a")

	link.href = url
	link.download = `spooled-${year}.csv`
	link.click()
	URL.revokeObjectURL(url)
}
