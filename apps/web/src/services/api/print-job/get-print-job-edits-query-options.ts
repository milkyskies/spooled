import { queryOptions } from "@tanstack/react-query"
import { PrintJobEdit } from "@/models/print-job-edit"
import { printJobsListPrintJobEdits } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintJobEditsQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.edits(id),
		queryFn: async () => {
			const response = await printJobsListPrintJobEdits(encodeURIComponent(id))

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPrintJobEdits", response.status, response.data)
			}

			return response.data.map(PrintJobEdit.fromApi)
		},
	})
