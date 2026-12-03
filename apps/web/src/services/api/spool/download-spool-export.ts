import { exportFileName } from "@/features/shelf/spool-file"
import { spoolsExportSpools } from "@/services/api/_generated/spooled"

export const downloadSpoolExport = async () => {
	const body = await spoolsExportSpools()

	const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }))
	const link = document.createElement("a")

	link.href = url
	link.download = exportFileName(new Date())
	link.click()
	URL.revokeObjectURL(url)
}
