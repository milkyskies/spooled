import { reportsGetYearReport } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

export const downloadYearReportCsv = async (year: number) => {
	const response = await reportsGetYearReport(String(year), { format: "csv" })

	if (typeof response.data !== "string") {
		throw new UnexpectedResponse("GetYearReport", response.status, response.data)
	}

	const url = URL.createObjectURL(new Blob([response.data], { type: "text/csv;charset=utf-8" }))
	const link = document.createElement("a")

	link.href = url
	link.download = `spooled-${year}.csv`
	link.click()
	URL.revokeObjectURL(url)
}
