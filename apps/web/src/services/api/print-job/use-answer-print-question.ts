import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintJob } from "@/models/print-job"
import { PrintQuestion, type QuestionAnswer } from "@/models/print-question"
import { printJobsAnswerPrintQuestion } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { productKeys } from "@/services/api/product/product-keys"
import { reportKeys } from "@/services/api/report/report-keys"
import { spoolKeys } from "@/services/api/spool/spool-keys"
import { printJobKeys } from "./print-job-keys"

interface AnswerVariables {
	readonly id: string
	readonly answer: QuestionAnswer
	// The updatedAt of the print as the page showed it, so a change after that is refused.
	readonly seenUpdatedAt: string
	readonly failureReason?: string
	// The token of the alert link. Only the first answer takes one.
	readonly token?: string
	// The answer this one replaces, as the API wrote its moment.
	readonly replaces?: string
}

export const useAnswerPrintQuestion = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async ({ id, ...body }: AnswerVariables) => {
			const answered = await printJobsAnswerPrintQuestion(id, body)
			const { edit: _edit, ...detail } = answered.print

			return {
				question: PrintQuestion.fromApi(answered.question),
				job: PrintJob.fromApi(detail),
			}
		},
		onSuccess: ({ question, job }) => {
			queryClient.setQueryData(printJobKeys.question(job.id), Option.some(question))
			queryClient.setQueryData(printJobKeys.one(job.id), Option.some(job))
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: spoolKeys.all })
			void queryClient.invalidateQueries({ queryKey: designKeys.costs() })
			void queryClient.invalidateQueries({ queryKey: productKeys.all })
			void queryClient.invalidateQueries({ queryKey: reportKeys.all })

			return queryClient.invalidateQueries({ queryKey: printJobKeys.all })
		},
	})
}

export type AnswerPrintQuestion = ReturnType<typeof useAnswerPrintQuestion>
