import { queryOptions } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintQuestion } from "@/models/print-question"
import { printJobsGetPrintQuestion } from "@/services/api/_generated/spooled"
import { absentWhenMissing } from "@/services/api/api-failure"
import { printJobKeys } from "./print-job-keys"

export const getPrintQuestionQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.question(id),
		queryFn: async () =>
			Option.map(
				await absentWhenMissing(printJobsGetPrintQuestion(encodeURIComponent(id))),
				PrintQuestion.fromApi,
			),
	})
