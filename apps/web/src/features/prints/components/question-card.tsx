import { useState } from "react"
import { SaveProblem } from "@/features/prints/components/save-problem"
import { type EditNames, saveProblem } from "@/features/prints/edit-wording"
import { momentText } from "@/features/prints/print-detail-wording"
import { Button } from "@/features/shared/ui/button"
import { Textarea } from "@/features/shared/ui/textarea"
import type { PrintJob } from "@/models/print-job"
import type { PrintQuestion } from "@/models/print-question"
import { useAnswerPrintQuestion } from "@/services/api/print-job/use-answer-print-question"

interface QuestionCardProps {
	job: PrintJob
	question: PrintQuestion
	names: EditNames
	// The token of the alert link. Only the first answer takes one.
	token?: string | undefined
}

export function QuestionCard(props: QuestionCardProps) {
	const { question } = props
	const answer = useAnswerPrintQuestion()
	const [changing, setChanging] = useState(false)
	const [failing, setFailing] = useState(false)
	const [reason, setReason] = useState("")
	const answered = question.answer !== undefined
	const asking = !answered || changing

	const send = (choice: "good" | "failed") => {
		if (answer.isPending) return

		const failureReason =
			choice === "failed" && reason.trim() !== "" ? { failureReason: reason } : {}
		const proof =
			question.answeredAtText !== undefined
				? { replaces: question.answeredAtText }
				: props.token !== undefined
					? { token: props.token }
					: {}

		answer.mutate(
			{
				id: question.printJobId,
				answer: choice,
				seenUpdatedAt: props.job.updatedAt,
				...failureReason,
				...proof,
			},
			{
				onSuccess: () => {
					setChanging(false)
					setFailing(false)
					setReason("")
				},
			},
		)
	}

	return (
		<section className="tile flex max-w-3xl flex-col gap-3 p-3">
			{!asking && (
				<>
					<h2 className="type-heading">
						{question.answer === "good" ? "You said it came out good" : "You said it went wrong"}
					</h2>
					<p className="text-sm text-muted-foreground">
						{question.answeredBy === undefined ? "" : `${question.answeredBy}, `}
						{momentText(question.answeredAt)}
					</p>
					<Button variant="outline" onClick={() => setChanging(true)}>
						Change the answer
					</Button>
				</>
			)}
			{asking && !failing && (
				<>
					<h2 className="type-heading">How did it come out?</h2>
					<Button disabled={answer.isPending} onClick={() => send("good")}>
						Good
					</Button>
					<Button variant="outline" disabled={answer.isPending} onClick={() => setFailing(true)}>
						Something went wrong
					</Button>
					{changing && (
						<Button variant="ghost" onClick={() => setChanging(false)}>
							Keep the answer
						</Button>
					)}
				</>
			)}
			{asking && failing && (
				<>
					<h2 className="type-heading">What went wrong?</h2>
					<Textarea
						aria-label="What went wrong"
						rows={2}
						value={reason}
						onChange={(event) => setReason(event.target.value)}
					/>
					<Button disabled={answer.isPending} onClick={() => send("failed")}>
						Save
					</Button>
					<Button variant="ghost" onClick={() => setFailing(false)}>
						Back
					</Button>
				</>
			)}
			{answer.isError && <SaveProblem problem={saveProblem(answer.error, props.names)} />}
		</section>
	)
}
