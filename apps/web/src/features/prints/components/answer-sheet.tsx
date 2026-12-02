import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Option } from "effect"
import { QuestionCard } from "@/features/prints/components/question-card"
import { usePrintNames } from "@/features/prints/use-print-names"
import { outcomeLabels } from "@/features/shared/print-wording"
import type { PrintJob } from "@/models/print-job"
import type { PrintQuestion } from "@/models/print-question"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"
import { getPrintQuestionQueryOptions } from "@/services/api/print-job/get-print-question-query-options"

interface AnswerSheetProps {
	id: string
	token: string | undefined
}

interface AnswerFormProps {
	job: PrintJob
	question: PrintQuestion
	token: string | undefined
}

function AnswerForm(props: AnswerFormProps) {
	const names = usePrintNames(props.job)

	return (
		<div className="flex max-w-3xl flex-col gap-4">
			<header className="flex flex-col gap-1 wrap-anywhere">
				<h1 className="type-sheet">{props.job.title}</h1>
				<p className="type-heading">Recorded as: {outcomeLabels[props.job.outcome]}</p>
			</header>
			<QuestionCard job={props.job} question={props.question} names={names} token={props.token} />
			<Link
				to="/prints/$id"
				params={{ id: props.job.id }}
				className="flex min-h-11 w-fit items-center text-sm font-medium hover:underline"
			>
				Open the print
			</Link>
		</div>
	)
}

export function AnswerSheet(props: AnswerSheetProps) {
	const { data: job } = useSuspenseQuery(getPrintJobQueryOptions(props.id))
	const { data: question } = useSuspenseQuery(getPrintQuestionQueryOptions(props.id))

	if (Option.isNone(job)) return <p className="text-sm">No such print</p>
	if (Option.isNone(question)) return <p className="text-sm">This print has no question</p>

	return <AnswerForm job={job.value} question={question.value} token={props.token} />
}
