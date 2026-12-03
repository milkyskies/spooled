import { queryOptions } from "@tanstack/react-query"
import { PrintJobEdit } from "@/models/print-job-edit"
import { printJobsListPrintJobEdits } from "@/services/api/_generated/spooled"
import { printJobKeys } from "./print-job-keys"

export const getPrintJobEditsQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.edits(id),
		queryFn: async () => {
			const body = await printJobsListPrintJobEdits(encodeURIComponent(id))

			return body.map(PrintJobEdit.fromApi)
		},
	})
