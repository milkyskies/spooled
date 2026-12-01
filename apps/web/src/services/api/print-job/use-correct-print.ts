import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintJob } from "@/models/print-job"
import { PrintJobEdit } from "@/models/print-job-edit"
import {
	type PrintJobsUpdatePrintJobBody,
	printJobsUpdatePrintJob,
} from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { productKeys } from "@/services/api/product/product-keys"
import { reportKeys } from "@/services/api/report/report-keys"
import { spoolKeys } from "@/services/api/spool/spool-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"
import { PrintRefused, refusalOf } from "./print-refused"

export type PrintCorrection = Omit<PrintJobsUpdatePrintJobBody, "seenUpdatedAt">

interface CorrectPrintVariables {
	readonly seen: PrintJob
	readonly correction: PrintCorrection
}

export const useCorrectPrint = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ seen, correction }: CorrectPrintVariables) => {
			const response = await printJobsUpdatePrintJob(seen.id, {
				seenUpdatedAt: seen.updatedAt,
				...correction,
			})

			// The API also answers 400 and 500, which its OpenAPI file leaves out.
			const status: number = response.status

			switch (response.status) {
				case 200: {
					const { edit, ...detail } = response.data

					return {
						job: PrintJob.fromApi(detail),
						edit: edit === null ? undefined : PrintJobEdit.fromApi(edit),
					}
				}
				case 404:
				case 409:
				case 422:
					throw new PrintRefused(refusalOf(response.data))
				default:
					throw new UnexpectedResponse("UpdatePrintJob", status, response)
			}
		},
		onSuccess: async ({ job }) => {
			await queryClient.cancelQueries({ queryKey: printJobKeys.one(job.id) })

			// The next correction must send the new updatedAt, so the page cannot wait for a refetch.
			queryClient.setQueryData(printJobKeys.one(job.id), Option.some(job))
		},
		// Waiting for the print keeps the page busy until a newer version stands in it.
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: spoolKeys.all })
			void queryClient.invalidateQueries({ queryKey: designKeys.costs() })
			void queryClient.invalidateQueries({ queryKey: productKeys.all })
			void queryClient.invalidateQueries({ queryKey: reportKeys.all })

			return queryClient.invalidateQueries({ queryKey: printJobKeys.all })
		},
	})
}

export type CorrectPrint = ReturnType<typeof useCorrectPrint>
