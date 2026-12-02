import { exportFileName } from "@/features/shelf/spool-file"
import { spoolsExportSpools } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"

export const downloadSpoolExport = async () => {
	const response = await spoolsExportSpools()

	if (response.status !== 200) {
		throw new UnexpectedResponse("ExportSpools", response.status, response.data)
	}

	const url = URL.createObjectURL(new Blob([response.data], { type: "text/csv;charset=utf-8" }))
	const link = document.createElement("a")

	link.href = url
	link.download = exportFileName(new Date())
	link.click()
	URL.revokeObjectURL(url)
}
