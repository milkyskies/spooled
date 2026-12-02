import { queryOptions } from "@tanstack/react-query"
import { Option } from "effect"
import { PrintQuestion } from "@/models/print-question"
import { printJobsGetPrintQuestion } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { printJobKeys } from "./print-job-keys"

export const getPrintQuestionQueryOptions = (id: string) =>
	queryOptions({
		queryKey: printJobKeys.question(id),
		queryFn: async () => {
			const response = await printJobsGetPrintQuestion(encodeURIComponent(id))

			if (response.status === 200) return Option.some(PrintQuestion.fromApi(response.data))

			// The API answers 400 to an id that is not a UUID, which its OpenAPI file leaves out.
			const status: number = response.status

			if (status === 400 || status === 404) return Option.none()

			throw new UnexpectedResponse("GetPrintQuestion", status, response.data)
		},
	})
