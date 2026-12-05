import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import type { PrinterStatus } from "@/models/printer-status"
import { getPrintJobsQueryOptions } from "@/services/api/print-job/get-print-jobs-query-options"
import { printJobKeys } from "@/services/api/print-job/print-job-keys"
import { getPlateClearanceQueryOptions } from "@/services/api/printer/get-plate-clearance-query-options"
import { railView } from "./rail-view"

// Plain queries keep the printer readings on screen while the plate and the prints load.
export const useRailView = (status: PrinterStatus) => {
	const queryClient = useQueryClient()
	const { data: clearance } = useQuery(getPlateClearanceQueryOptions())
	const { data: jobs } = useQuery(getPrintJobsQueryOptions())

	// The prints list does not poll, so a print that starts or ends asks for it again to show the new last print.
	const seenState = useRef(status.state)

	useEffect(() => {
		if (seenState.current === status.state) return

		seenState.current = status.state
		void queryClient.invalidateQueries({ queryKey: printJobKeys.list() })
	}, [status.state, queryClient])

	return railView(status, clearance, jobs)
}
